"use client";

import { RealtimeClient, type RealtimeChannel } from "@supabase/realtime-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toStorefrontSettings, type BranchSettingsRow, type StorefrontSettings } from "@shared/lib/branchSettings";
import { type MemberRole, type OrderRow, type Workflow } from "@/lib/admin/types";
import { ApiError, apiGet } from "@/lib/api";
import { useT } from "@/lib/i18n/I18nProvider";
import { customerLabel } from "@/lib/i18n/labels";
import { activeTranslator } from "@/lib/i18n/translate";
import { errorText } from "./ui";

/**
 * Admin session for this cafe (Spicy Garden's AdminBranchProvider +
 * AudioAlertProvider + CafeStatusContext in one): the signed-in member, their
 * role, the outlet and its settings, live order events, the pending-order badge
 * and the new-order chime.
 *
 * No Supabase sign-in token exists in the browser. Everything comes from this
 * portal's own server (/api/admin/*), which holds the session in an encrypted,
 * HttpOnly cookie. Live alerts arrive on the cafe's secret Realtime channel
 * (migration 0020): the browser listens with Supabase's PUBLIC key only, the
 * messages carry just { kind, id, branch_id, op }, and details are fetched through
 * the portal's API. A 45-second poll backs it up.
 */

export interface AdminUser {
  id: string;
  email: string;
}

export interface AdminContextValue {
  user: AdminUser;
  role: MemberRole;
  isManager: boolean;
  /** Owners only: prices, UPI ID, tax and GST settings, the team */
  isOwner: boolean;
  /** The signed-in member has an authenticator app (two-step verification) turned on */
  mfaEnabled: boolean;
  cafe: { id: string; name: string; timezone: string };
  branch: { id: string; name: string };
  branchSettings: BranchSettingsRow;
  storeSettings: StorefrontSettings;
  workflow: Workflow;
  /**
   * Billing settings (owner-only, migration 0023): prices include GST (worked out of the
   * price, not added), tax-invoice numbers only on "Generate bill", and whether the
   * database has part payments and custom orders at all (ready).
   */
  billing: { gstInclusive: boolean; invoiceOnDemand: boolean; ready: boolean; gstDocs: boolean; customForStaff: boolean; holds: boolean; supplierGstin?: string | null; outletGstin?: string | null; gstinRequired?: boolean; gstinUnknown?: boolean; orderEdits?: boolean };
  /** The server already had this session locked when the portal loaded */
  startedLocked: boolean;
  reloadBranchSettings: () => Promise<void>;
  /** Re-reads the badge counts now (e.g. right after accepting or cancelling an order) */
  refreshCounts: () => Promise<void>;
  /** Increments on every order insert/update (realtime or poll); pages refetch on change */
  orderVersion: number;
  pendingCount: number;
  realtimeConnected: boolean;
  /** Increments when a booking is made or changes (realtime or poll) */
  bookingVersion: number;
  /** Website booking requests waiting for a reply */
  pendingBookings: number;
  soundEnabled: boolean;
  toggleSound: () => void;
  /** Loud service bell (default) or soft chime, per device */
  chimeStyle: ChimeStyle;
  setChimeStyle: (style: ChimeStyle) => void;
  playChime: () => void;
  alert: OrderRow | null;
  dismissAlert: () => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin must be used inside <AdminProvider>");
  return ctx;
}

const SOUND_KEY = "floresta_admin_sound";
const POLL_MS = 45_000;
const REMINDER_MS = 90_000;

interface EventChannel {
  url: string;
  key: string;
  topic: string;
}

interface ContextResponse {
  user: AdminUser;
  role: MemberRole;
  mfaEnabled: boolean;
  cafe: { id: string; name: string; timezone: string };
  branch: { id: string; name: string };
  branchSettings: BranchSettingsRow;
  workflow: Workflow;
  billing?: { gstInclusive: boolean; invoiceOnDemand: boolean; ready: boolean; gstDocs?: boolean; customForStaff?: boolean; holds?: boolean; supplierGstin?: string | null; outletGstin?: string | null; gstinRequired?: boolean; gstinUnknown?: boolean; orderEdits?: boolean };
  locked: boolean;
  events: EventChannel | null;
}

interface CountsResponse {
  pendingOrders: number;
  pendingBookings: number;
  events: EventChannel | null;
}

type Ready = Omit<
  AdminContextValue,
  "orderVersion" | "pendingCount" | "bookingVersion" | "pendingBookings" | "realtimeConnected" | "soundEnabled" | "toggleSound" | "chimeStyle" | "setChimeStyle" | "playChime" | "alert" | "dismissAlert" | "storeSettings" | "reloadBranchSettings" | "refreshCounts" | "branchSettings"
> & { events: EventChannel | null };

type Phase = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; value: Ready };

/**
 * New-order sounds, synthesised in the browser (no audio file, so nothing to license).
 *   loud: a counter service bell, "ding-ding … ding-ding", compressed to cut through kitchen noise
 *   soft: three gentle wind-chime notes
 */
export type ChimeStyle = "loud" | "soft";
const CHIME_KEY = "floresta_admin_chime";
let audioCtx: AudioContext | null = null;

function readChimeStyle(): ChimeStyle {
  try {
    return localStorage.getItem(CHIME_KEY) === "soft" ? "soft" : "loud";
  } catch {
    return "loud";
  }
}

/** One bell strike: a struck-metal tone (fundamental + inharmonic overtones) with a sharp attack. */
function strike(ac: AudioContext, out: AudioNode, t: number, freq: number, level: number) {
  for (const [ratio, amp, decay] of [
    [1, 1, 1.6],
    [2.76, 0.55, 0.9],
    [5.4, 0.3, 0.5],
    [8.93, 0.15, 0.3],
  ] as const) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.value = freq * ratio;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level * amp, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + decay + 0.05);
  }
}

function chime(style: ChimeStyle = readChimeStyle()) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audioCtx ??= new Ctx();
    const ac = audioCtx;
    void ac.resume();
    const now = ac.currentTime + 0.02;

    if (style === "loud") {
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.ratio.value = 6;
      const master = ac.createGain();
      master.gain.value = 1;
      comp.connect(master).connect(ac.destination);
      for (const start of [0, 0.95]) {
        strike(ac, comp, now + start, 1318.5, 0.9);
        strike(ac, comp, now + start + 0.22, 987.8, 0.9);
      }
      return;
    }

    [880, 1318.5, 1760].forEach((freq, i) => {
      const t = now + i * 0.18;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      osc.connect(gain).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 1);
    });
  } catch {
    /* audio blocked until the first click; the visual alert still shows */
  }
}

export function AdminProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const t = useT();
  const [branchSettings, setBranchSettings] = useState<BranchSettingsRow | null>(null);
  const [orderVersion, setOrderVersion] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  // Read by the safety-net poll without restarting it
  const liveRef = useRef(false);
  useEffect(() => {
    liveRef.current = realtimeConnected;
  }, [realtimeConnected]);
  const [bookingVersion, setBookingVersion] = useState(0);
  const [pendingBookings, setPendingBookings] = useState(0);
  const [events, setEvents] = useState<EventChannel | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(() => typeof window !== "undefined" && localStorage.getItem(SOUND_KEY) === "on");
  const [alert, setAlert] = useState<OrderRow | null>(null);
  const seenRef = useRef<Set<string>>(new Set());
  const soundRef = useRef(false);
  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  // ---- session, membership, outlet (all from the portal's server) ----
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const c = await apiGet<ContextResponse>("context");
        if (cancelled) return;
        setBranchSettings(c.branchSettings);
        setEvents(c.events);
        setPhase({
          kind: "ready",
          value: {
            user: c.user,
            role: c.role,
            isManager: c.role === "owner" || c.role === "manager",
            isOwner: c.role === "owner",
            mfaEnabled: c.mfaEnabled,
            cafe: c.cafe,
            branch: c.branch,
            workflow: c.workflow,
            billing: { gstInclusive: false, invoiceOnDemand: false, ready: false, ...c.billing, gstDocs: c.billing?.gstDocs === true, customForStaff: c.billing?.customForStaff === true, holds: c.billing?.holds === true },
            startedLocked: c.locked,
            events: c.events,
          },
        });
      } catch (err) {
        if (cancelled) return;
        // Signed out / not a member: lib/api.ts is already on its way to the sign-in page
        if (err instanceof ApiError && (err.status === 401 || err.code === "NOT_MEMBER")) return;
        if (err instanceof ApiError && err.code === "NOT_CONFIGURED") {
          setPhase({ kind: "error", message: activeTranslator()("provider.notConfigured") });
          return;
        }
        setPhase({ kind: "error", message: err instanceof Error && err.message ? errorText(err) : activeTranslator()("provider.loadFailed") });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const ready = phase.kind === "ready" ? phase.value : null;

  const reloadBranchSettings = useCallback(async () => {
    try {
      const { branchSettings: bs } = await apiGet<{ branchSettings: BranchSettingsRow | null }>("settings/branch");
      if (bs) setBranchSettings(bs);
    } catch {
      // keep the last settings
    }
  }, []);

  /** Badge counts and the current alert channel (rotates daily). Works while locked. */
  const refreshPending = useCallback(async () => {
    try {
      const c = await apiGet<CountsResponse>("counts");
      setPendingCount(c.pendingOrders);
      setPendingBookings(c.pendingBookings);
      setEvents((prev) => (prev?.topic === c.events?.topic ? prev : c.events));
    } catch {
      // the next poll tries again
    }
  }, []);

  /** A new order: chime and browser notification always; the alert card needs an unlocked portal. */
  const announce = useCallback(async (orderId: string) => {
    if (seenRef.current.has(orderId)) return;
    seenRef.current.add(orderId);
    if (soundRef.current) chime();
    try {
      const { order } = await apiGet<{ order: OrderRow | null }>("orders/one", { id: orderId });
      if (!order) return;
      setAlert(order);
      if (document.hidden && "Notification" in window && Notification.permission === "granted") {
        const tr = activeTranslator();
        new Notification(tr("provider.notifyOrder", { ref: order.order_ref }), { body: `${customerLabel(tr, order)} · ₹${order.total}`, tag: order.id });
      }
    } catch {
      // locked (no customer details while locked) or offline: the chime and badge still tell the kitchen
    }
  }, []);

  const announceBooking = useCallback(async (bookingId: string) => {
    if (soundRef.current) chime();
    if (!(document.hidden && "Notification" in window && Notification.permission === "granted")) return;
    try {
      const { booking } = await apiGet<{ booking: { id: string; booking_ref: string; name: string; guests: number } | null }>("bookings/one", { id: bookingId });
      const tr = activeTranslator();
      if (booking) new Notification(tr("provider.notifyBooking", { ref: booking.booking_ref }), { body: tr("provider.notifyGuests", { name: booking.name, n: booking.guests }), tag: booking.id });
    } catch {
      // locked or offline
    }
  }, []);

  // ---- seed "seen" with the latest orders so a reload doesn't re-alert; safety-net poll ----
  useEffect(() => {
    if (!ready) return;
    let stopped = false;
    (async () => {
      try {
        const { ids } = await apiGet<{ ids: string[] }>("orders/recent", { limit: "100" });
        ids.forEach((id) => seenRef.current.add(id));
      } catch {
        // nothing seeded: the first poll may chime for recent orders once
      }
      if (!stopped) await refreshPending();
    })();

    // Safety net if the live channel drops (laptop sleep, flaky Wi-Fi)
    const poll = setInterval(async () => {
      try {
        const { ids } = await apiGet<{ ids: string[] }>("orders/recent", { limit: "5" });
        const fresh = ids.filter((id) => !seenRef.current.has(id));
        // Without the live channel, changes to existing orders (a status moved on
        // another screen) arrive no other way: refresh the lists on every poll then
        if (fresh.length || !liveRef.current) setOrderVersion((v) => v + 1);
        for (const id of fresh) await announce(id);
      } catch {
        // the next poll tries again
      }
      await refreshPending();
    }, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(poll);
    };
  }, [ready, refreshPending, announce]);

  // ---- live alerts: the cafe's secret channel, public key only ----
  useEffect(() => {
    if (!ready || !events) return;
    const branchId = ready.branch.id;
    let channel: RealtimeChannel | null = null;
    const client = new RealtimeClient(`${events.url.replace(/^http/, "ws")}/realtime/v1`, { params: { apikey: events.key } });
    channel = client
      .channel(events.topic, { config: { private: true } })
      .on("broadcast", { event: "order" }, ({ payload }) => {
        const p = payload as { id?: string; branch_id?: string; op?: string };
        if (typeof p.id !== "string" || p.branch_id !== branchId) return;
        setOrderVersion((v) => v + 1);
        void refreshPending();
        if (p.op === "INSERT") void announce(p.id);
      })
      .on("broadcast", { event: "booking" }, ({ payload }) => {
        const p = payload as { id?: string; branch_id?: string; op?: string };
        if (typeof p.id !== "string" || p.branch_id !== branchId) return;
        setBookingVersion((v) => v + 1);
        void refreshPending();
        if (p.op === "INSERT") void announceBooking(p.id);
      })
      .subscribe((status) => setRealtimeConnected(status === "SUBSCRIBED"));
    return () => {
      setRealtimeConnected(false);
      if (channel) void client.removeChannel(channel);
      client.disconnect();
    };
  }, [ready, events, refreshPending, announce, announceBooking]);

  // Reminder chime while orders wait to be accepted
  useEffect(() => {
    if (!soundEnabled || pendingCount === 0) return;
    const id = setInterval(() => chime(), REMINDER_MS);
    return () => clearInterval(id);
  }, [soundEnabled, pendingCount]);

  const [chimeStyle, setChimeStyleState] = useState<ChimeStyle>(() => (typeof window !== "undefined" ? readChimeStyle() : "loud"));
  const setChimeStyle = useCallback((style: ChimeStyle) => {
    setChimeStyleState(style);
    try {
      localStorage.setItem(CHIME_KEY, style);
    } catch {
      // storage unavailable: applies until reload
    }
    chime(style); // preview the choice
  }, []);

  const toggleSound = useCallback(() => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    } catch {
      // storage unavailable: applies until reload
    }
    if (next) {
      chime(); // the click unlocks audio for later alerts
      if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
    }
  }, [soundEnabled]);

  const value = useMemo<AdminContextValue | null>(() => {
    if (!ready || !branchSettings) return null;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { events: _events, ...rest } = ready;
    return {
      ...rest,
      branchSettings,
      storeSettings: toStorefrontSettings(branchSettings, true),
      reloadBranchSettings,
      refreshCounts: refreshPending,
      orderVersion,
      pendingCount,
      realtimeConnected,
      bookingVersion,
      pendingBookings,
      soundEnabled,
      toggleSound,
      chimeStyle,
      setChimeStyle,
      playChime: () => chime(chimeStyle),
      alert,
      dismissAlert: () => setAlert(null),
    };
  }, [ready, branchSettings, reloadBranchSettings, refreshPending, orderVersion, pendingCount, bookingVersion, pendingBookings, realtimeConnected, soundEnabled, toggleSound, chimeStyle, setChimeStyle, alert]);

  if (phase.kind === "error") return <AdminMessage title={t("provider.errorTitle")}>{phase.message}</AdminMessage>;
  if (!value) return <AdminMessage title={t("provider.loading")} loading />;
  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

function AdminMessage({ title, children, loading }: { title: string; children?: ReactNode; loading?: boolean }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 text-center shadow-card">
        {loading && <div className="mx-auto mb-4 size-8 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-hidden />}
        <h1 className="font-display text-lg font-semibold text-ink">{title}</h1>
        {children && <p className="mt-2 text-sm leading-relaxed text-ink-muted [&_code]:rounded [&_code]:bg-surface-2 [&_code]:px-1 [&_code]:text-xs">{children}</p>}
      </div>
    </div>
  );
}

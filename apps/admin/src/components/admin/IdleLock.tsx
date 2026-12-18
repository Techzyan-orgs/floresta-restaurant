"use client";

import { BellRing, CalendarCheck, Lock, LogOut } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { TURNSTILE_ENABLED, TurnstileWidget, type TurnstileHandle } from "@shared/components/ui/TurnstileWidget";
import { LOCKED_EVENT, apiPost } from "@/lib/api";
import { useT } from "@/lib/i18n/I18nProvider";
import { Notice, Spinner, errorText, inputClass } from "./ui";

/** Minutes without a click or key press before the portal locks (0 = never). The server enforces the same rule. */
const LOCK_MINUTES = Number(process.env.NEXT_PUBLIC_ADMIN_LOCK_MINUTES ?? 60);
/** While someone is using the screen, the server hears about it at most this often (keeps its idle lock in step). */
const HEARTBEAT_MS = 4 * 60_000;
/** Shared between this device's admin tabs so they lock and unlock together. Not a secret: the server decides. */
const LOCK_KEY = "floresta_admin_locked";

function setTabsLocked(locked: boolean) {
  try {
    if (locked) localStorage.setItem(LOCK_KEY, "1");
    else localStorage.removeItem(LOCK_KEY);
  } catch {
    // storage unavailable: this tab only
  }
}

/**
 * Locks the admin portal after a period of inactivity (shared kitchen tablets, a laptop
 * left open at the counter). The lock is enforced by the portal's SERVER: a locked
 * session gets no customer data at all, only the order/booking counts and the chime,
 * and unlocking needs the password, checked on the server. After staying locked for
 * NEXT_PUBLIC_ADMIN_SIGNOUT_AFTER_LOCK_MINUTES the server ends the session. This
 * component shows the lock screen, notices inactivity on this device, and sends a
 * heartbeat while someone is using the screen.
 */
export function IdleLock({
  email,
  pendingOrders,
  pendingBookings,
  startedLocked,
  onSignOut,
  children,
}: {
  email: string;
  pendingOrders: number;
  pendingBookings: number;
  startedLocked: boolean;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const [locked, setLocked] = useState(startedLocked);
  const lastActive = useRef(0);
  const lastBeat = useRef(0);

  useEffect(() => {
    const now = Date.now();
    lastActive.current = now;
    lastBeat.current = now;
    const touch = () => (lastActive.current = Date.now());
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCK_KEY) setLocked(e.newValue === "1");
    };
    const onServerLocked = () => {
      setTabsLocked(true);
      setLocked(true);
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(LOCKED_EVENT, onServerLocked);
    const timer = window.setInterval(() => {
      const t = Date.now();
      if (LOCK_MINUTES > 0 && t - lastActive.current > LOCK_MINUTES * 60_000) {
        lockNow();
        return;
      }
      // Someone is using the screen: let the server know now and then
      if (t - lastActive.current < HEARTBEAT_MS && t - lastBeat.current > HEARTBEAT_MS) {
        lastBeat.current = t;
        void apiPost("auth/activity").catch(() => undefined);
      }
    }, 20_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch));
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(LOCKED_EVENT, onServerLocked);
      window.clearInterval(timer);
    };
  }, []);

  const unlock = () => {
    setTabsLocked(false);
    lastActive.current = Date.now();
    setLocked(false);
  };

  if (!locked) return <>{children}</>;
  return <LockScreen email={email} pendingOrders={pendingOrders} pendingBookings={pendingBookings} onUnlock={unlock} onSignOut={onSignOut} />;
}

function LockScreen({
  email,
  pendingOrders,
  pendingBookings,
  onUnlock,
  onSignOut,
}: {
  email: string;
  pendingOrders: number;
  pendingBookings: number;
  onUnlock: () => void;
  onSignOut: () => void;
}) {
  const t = useT();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const captchaRef = useRef<TurnstileHandle>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    setError(null);
    try {
      // The password is checked on the server, which then lifts the lock
      await apiPost("auth/unlock", { password, captchaToken: captcha });
    } catch (err) {
      setBusy(false);
      return setError(errorText(err));
    } finally {
      captchaRef.current?.reset();
    }
    setBusy(false);
    setPassword("");
    onUnlock();
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas p-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 text-center shadow-raised">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-soft-ink">
          <Lock className="size-6" aria-hidden />
        </div>
        <h1 className="mt-3 font-display text-lg font-semibold text-ink">{t("lock.title")}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {LOCK_MINUTES % 60 === 0 ? t.n("lock.afterHours", LOCK_MINUTES / 60) : t("lock.afterMinutes", { n: LOCK_MINUTES })}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2 text-left">
          <div className={`rounded-xl border p-3 ${pendingOrders ? "border-danger/40 bg-danger-soft text-danger-ink" : "border-line bg-surface-2 text-ink-muted"}`}>
            <BellRing className="size-4" aria-hidden />
            <p className="mt-1 text-2xl font-bold tabular-nums">{pendingOrders}</p>
            <p className="text-xs font-semibold">{t.n("lock.newOrders", pendingOrders)}</p>
          </div>
          <div className={`rounded-xl border p-3 ${pendingBookings ? "border-warning/40 bg-warning-soft text-warning-ink" : "border-line bg-surface-2 text-ink-muted"}`}>
            <CalendarCheck className="size-4" aria-hidden />
            <p className="mt-1 text-2xl font-bold tabular-nums">{pendingBookings}</p>
            <p className="text-xs font-semibold">{t.n("lock.bookingRequests", pendingBookings)}</p>
          </div>
        </div>

        <form onSubmit={submit} className="mt-5 space-y-3 text-left">
          <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
          <label htmlFor="unlock-password" className="block text-xs font-semibold text-ink-muted">
            {t("lock.passwordFor", { email })}
          </label>
          <input id="unlock-password" type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
          {TURNSTILE_ENABLED && <TurnstileWidget ref={captchaRef} action="login" onToken={setCaptcha} />}
          {error && <Notice tone="error">{error}</Notice>}
          <button type="submit" disabled={busy || !password} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-2.5 text-sm font-semibold text-on-brand hover:bg-brand-hover disabled:opacity-60">
            {busy ? <Spinner /> : <Lock className="size-4" aria-hidden />} {t("lock.unlock")}
          </button>
        </form>
        <button type="button" onClick={onSignOut} className="mt-3 flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink">
          <LogOut className="size-3.5" aria-hidden /> {t("lock.signOutInstead")}
        </button>
      </div>
    </div>
  );
}

/** Locks every open admin tab on this device right away, and the session on the server. */
export function lockNow() {
  setTabsLocked(true);
  window.dispatchEvent(new StorageEvent("storage", { key: LOCK_KEY, newValue: "1" }));
  void apiPost("auth/lock").catch(() => undefined);
}

/** Clears the lock (used on sign-out so the next person starts at the sign-in page, not a lock screen). */
export function clearLock() {
  setTabsLocked(false);
  try {
    localStorage.removeItem("floresta_admin_locked_at");
  } catch {
    // fine
  }
}

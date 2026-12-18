"use client";

import { CalendarCheck, CalendarClock, Check, Clock, Download, Inbox, PartyPopper, Phone, RefreshCw, Search, StickyNote, UserCheck, UserX, Users, X } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { EmptyState, Loading, Notice, PageHeader, StatCard, errorText, inputClass, useLoader } from "@/components/admin/ui";
import { WhatsAppIcon } from "@shared/components/ui/WhatsAppIcon";
import { downloadCsv, toCsv } from "@/lib/admin/csv";
import { fmtDateTime, istDateKey } from "@/lib/admin/types";
import { useT } from "@/lib/i18n/I18nProvider";
import type { MessageKey } from "@/lib/i18n/en";
import * as L from "@/lib/i18n/labels";
import { cn } from "@shared/lib/format";
import { apiGet, apiPost } from "@/lib/api";

type Status = "requested" | "confirmed" | "declined" | "cancelled" | "arrived" | "no_show";

interface BookingRow {
  id: string;
  booking_ref: string;
  name: string;
  phone: string;
  guests: number;
  booking_date: string; // YYYY-MM-DD
  booking_time: string; // HH:MM:SS
  occasion: string | null;
  notes: string | null;
  status: Status;
  staff_note: string | null;
  source: "website" | "staff";
  created_at: string;
}

type Tab = "requests" | "upcoming" | "today" | "past" | "all";

const TABS: { id: Tab; label: MessageKey }[] = [
  { id: "requests", label: "bk.tabRequests" },
  { id: "today", label: "bk.tabToday" },
  { id: "upcoming", label: "bk.tabUpcoming" },
  { id: "past", label: "bk.tabPast" },
  { id: "all", label: "bk.tabAll" },
];

const STATUS_LABEL: Record<Status, string> = {
  requested: "New request",
  confirmed: "Confirmed",
  declined: "Declined",
  cancelled: "Cancelled",
  arrived: "Arrived",
  no_show: "No-show",
};

const STATUS_TONE: Record<Status, string> = {
  requested: "bg-danger-soft text-danger-ink",
  confirmed: "bg-success-soft text-success-ink",
  declined: "bg-surface-2 text-ink-muted",
  cancelled: "bg-surface-2 text-ink-muted",
  arrived: "bg-info-soft text-info-ink",
  no_show: "bg-warning-soft text-warning-ink",
};

const CLOSED: Status[] = ["declined", "cancelled", "arrived", "no_show"];

const dayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const fmtDay = (key: string) => dayFmt.format(new Date(`${key}T12:00:00Z`));
const fmtTime = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};

/**
 * Table & celebration bookings from the website (migration 0010). New requests
 * arrive live (chime + badge); staff confirm or decline them, then mark guests
 * as arrived or no-show. The WhatsApp / call links only open a chat with the
 * guest; nothing is sent automatically.
 */
export default function BookingsPage() {
  const { bookingVersion, cafe, isManager } = useAdmin();
  const t = useT();
  const [rows, setRows] = useState<BookingRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("requests");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      // Everything from two months back onwards, read page by page on the server
      const res = await apiGet<{ bookings: BookingRow[] }>("bookings");
      setError(null);
      setRows(res.bookings);
    } catch (err) {
      setError(errorText(err));
    }
  }, []);

  useLoader(load, bookingVersion);

  const today = istDateKey(new Date());

  const visible = useMemo(() => {
    if (!rows) return null;
    const q = query.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (q && !(r.name.toLowerCase().includes(q) || r.phone.includes(q) || r.booking_ref.toLowerCase().includes(q))) return false;
      switch (tab) {
        case "requests":
          return r.status === "requested";
        case "today":
          return r.booking_date === today && !["declined", "cancelled"].includes(r.status);
        case "upcoming":
          return r.booking_date >= today && (r.status === "confirmed" || r.status === "requested");
        case "past":
          return r.booking_date < today || CLOSED.includes(r.status);
        default:
          return true;
      }
    });
    // Past views read best newest first
    return tab === "past" || tab === "all" ? [...list].reverse() : list;
  }, [rows, tab, query, today]);

  const stats = useMemo(() => {
    const r = rows ?? [];
    const todays = r.filter((b) => b.booking_date === today && (b.status === "confirmed" || b.status === "arrived"));
    const end = new Date(`${today}T12:00:00Z`);
    end.setUTCDate(end.getUTCDate() + 7);
    const weekEnd = end.toISOString().slice(0, 10);
    return {
      requests: r.filter((b) => b.status === "requested").length,
      todayCount: todays.length,
      todayGuests: todays.reduce((s, b) => s + b.guests, 0),
      week: r.filter((b) => b.status === "confirmed" && b.booking_date >= today && b.booking_date <= weekEnd).length,
    };
  }, [rows, today]);

  async function update(row: BookingRow, patch: Partial<Pick<BookingRow, "status" | "staff_note">>) {
    setBusyId(row.id);
    setError(null);
    try {
      await apiPost("bookings/update", { id: row.id, ...patch });
    } catch (err) {
      setBusyId(null);
      return setError(errorText(err));
    }
    setBusyId(null);
    setRows((list) => list?.map((r) => (r.id === row.id ? { ...r, ...patch } : r)) ?? null);
  }

  const setStatus = (row: BookingRow, status: Status) => {
    if ((status === "declined" || status === "cancelled") && !window.confirm(t(status === "declined" ? "bk.confirmDecline" : "bk.confirmCancel", { ref: row.booking_ref }))) return;
    void update(row, { status });
  };

  const whatsappText = (r: BookingRow) =>
    r.status === "requested" || r.status === "confirmed"
      ? `Hi ${r.name}, your table at ${cafe.name} for ${r.guests} on ${fmtDay(r.booking_date)} at ${fmtTime(r.booking_time)} is confirmed (ref ${r.booking_ref}). See you under the canopy!`
      : `Hi ${r.name}, this is ${cafe.name} about your booking ${r.booking_ref}.`;

  // Bulk export of guests' names and numbers: managers and the owner only
  const exportCsv = () => {
    if (!isManager) return;
    const csv = toCsv(
      ["Ref", "Date", "Time", "Guests", "Name", "Phone", "Occasion", "Guest notes", "Status", "Staff note", "Requested (IST)"],
      (visible ?? []).map((r) => [
        r.booking_ref,
        r.booking_date,
        r.booking_time.slice(0, 5),
        r.guests,
        r.name,
        r.phone,
        r.occasion,
        r.notes,
        STATUS_LABEL[r.status],
        r.staff_note,
        fmtDateTime(r.created_at),
      ])
    );
    downloadCsv(`floresta-bookings-${tab}-${today}.csv`, csv);
  };

  return (
    <div>
      <PageHeader
        title={t("nav.bookings")}
        description={t("bk.description")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isManager && (
              <button type="button" onClick={exportCsv} disabled={!visible?.length} className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-muted hover:text-ink disabled:opacity-50">
                <Download className="size-3.5" aria-hidden /> {t("bk.exportCsv")}
              </button>
            )}
            <button type="button" onClick={() => void load()} className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-muted hover:text-ink">
              <RefreshCw className="size-3.5" aria-hidden /> {t("common.refresh")}
            </button>
          </div>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={t("bk.tabRequests")} value={stats.requests} hint={t("bk.waiting")} icon={<Inbox className="size-4" />} tone={stats.requests ? "danger" : "brand"} />
        <StatCard label={t("bk.tabToday")} value={stats.todayCount} hint={t("bk.guestsExpected", { n: stats.todayGuests })} icon={<CalendarCheck className="size-4" />} />
        <StatCard label={t("bk.next7")} value={stats.week} hint={t("bk.confirmedBookings")} icon={<CalendarClock className="size-4" />} tone="info" />
        <StatCard label={t("bk.shown")} value={visible?.length ?? 0} hint={t(TABS.find((tb) => tb.id === tab)?.label ?? "bk.tabAll")} icon={<Users className="size-4" />} tone="accent" />
      </div>

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t("bk.view")}>
          {TABS.map((tb) => (
            <button
              key={tb.id}
              type="button"
              role="tab"
              aria-selected={tab === tb.id}
              onClick={() => setTab(tb.id)}
              className={cn(
                "rounded-xl px-3.5 py-2 text-xs font-bold transition",
                tab === tb.id ? "bg-brand text-on-brand shadow-card" : "border border-line bg-surface text-ink-muted hover:text-ink"
              )}
            >
              {t(tb.label)}
              {tb.id === "requests" && stats.requests > 0 && <span className="ml-1.5 rounded-full bg-danger px-1.5 text-[10px] text-on-danger">{stats.requests}</span>}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("bk.searchPlaceholder")} aria-label={t("bk.searchLabel")} className={cn(inputClass, "pl-9")} />
        </div>
      </div>

      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      {!visible ? (
        !error && <Loading label={t("bk.loading")} />
      ) : visible.length === 0 ? (
        <EmptyState icon={<CalendarCheck className="size-6" />} title={tab === "requests" ? t("bk.noRequests") : t("bk.noneHere")}>
          {t("bk.emptyHint")}
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((r) => {
            const busy = busyId === r.id;
            const isToday = r.booking_date === today;
            const noteDraft = notes[r.id] ?? r.staff_note ?? "";
            return (
              <article
                key={r.id}
                className={cn(
                  "flex flex-col rounded-2xl border bg-surface p-4 shadow-card",
                  r.status === "requested" ? "border-danger/50 ring-2 ring-danger/15" : "border-line"
                )}
              >
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-lg font-semibold text-ink">{r.booking_ref}</h2>
                      <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-bold", STATUS_TONE[r.status])}>{L.bookingStatusLabel(t, r.status)}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-subtle" title={fmtDateTime(r.created_at)}>
                      {t("bk.requested", { when: L.timeAgo(t, r.created_at) })}
                    </p>
                  </div>
                  <span className="flex items-center gap-1 rounded-xl bg-surface-2 px-2.5 py-1 text-xs font-bold text-ink">
                    <Users className="size-3.5" aria-hidden /> {r.guests}
                  </span>
                </header>

                <div className={cn("mt-3 flex items-center gap-3 rounded-xl p-3", isToday ? "bg-brand-soft text-brand-soft-ink" : "bg-surface-2/70 text-ink")}>
                  <CalendarCheck className="size-5 shrink-0" aria-hidden />
                  <div className="text-sm">
                    <p className="font-bold">
                      {isToday ? t("common.today") : L.fmtDayKey(t, r.booking_date)} · {fmtTime(r.booking_time)}
                    </p>
                    {r.occasion && (
                      <p className="flex items-center gap-1 text-xs opacity-80">
                        <PartyPopper className="size-3" aria-hidden /> {r.occasion}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3 text-sm">
                  <p className="font-semibold text-ink">{r.name}</p>
                  <div className="mt-1 flex flex-wrap gap-3 text-xs">
                    <a href={`tel:+91${r.phone}`} className="flex items-center gap-1 font-semibold text-brand-text hover:underline">
                      <Phone className="size-3.5" aria-hidden /> {r.phone}
                    </a>
                    <a
                      href={`https://wa.me/91${r.phone}?text=${encodeURIComponent(whatsappText(r))}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 font-semibold text-success-ink hover:underline"
                    >
                      <WhatsAppIcon className="size-3.5" /> WhatsApp
                    </a>
                  </div>
                  {r.notes && (
                    <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-warning-soft/60 p-2 text-xs text-ink">
                      <StickyNote className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {r.notes}
                    </p>
                  )}
                </div>

                <label className="mt-3 block text-[11px] font-semibold text-ink-muted">
                  {t("bk.staffNote")}
                  <div className="mt-1 flex gap-1.5">
                    <input
                      value={noteDraft}
                      onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
                      maxLength={300}
                      placeholder={t("bk.notePlaceholder")}
                      className={cn(inputClass, "py-1.5 text-xs")}
                    />
                    {noteDraft !== (r.staff_note ?? "") && (
                      <button type="button" disabled={busy} onClick={() => void update(r, { staff_note: noteDraft.trim() || null })} className="shrink-0 rounded-lg bg-brand px-2.5 text-xs font-bold text-on-brand disabled:opacity-50">
                        {t("common.save")}
                      </button>
                    )}
                  </div>
                </label>

                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  {r.status === "requested" && (
                    <>
                      <button type="button" disabled={busy} onClick={() => setStatus(r, "confirmed")} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-bold text-on-brand shadow-card hover:bg-brand-hover disabled:opacity-50">
                        <Check className="size-4" aria-hidden /> {t("bk.confirm")}
                      </button>
                      <button type="button" disabled={busy} onClick={() => setStatus(r, "declined")} className="flex items-center justify-center gap-1.5 rounded-xl border border-line px-3 py-2 text-xs font-bold text-ink-muted hover:text-danger-ink disabled:opacity-50">
                        <X className="size-4" aria-hidden /> {t("bk.decline")}
                      </button>
                    </>
                  )}
                  {r.status === "confirmed" && (
                    <>
                      <button type="button" disabled={busy} onClick={() => setStatus(r, "arrived")} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-bold text-on-brand shadow-card hover:bg-brand-hover disabled:opacity-50">
                        <UserCheck className="size-4" aria-hidden /> {t("bk.arrived")}
                      </button>
                      <button type="button" disabled={busy} onClick={() => setStatus(r, "no_show")} className="flex items-center justify-center gap-1.5 rounded-xl border border-line px-3 py-2 text-xs font-bold text-ink-muted hover:text-ink disabled:opacity-50">
                        <UserX className="size-4" aria-hidden /> {t("bk.noShow")}
                      </button>
                      <button type="button" disabled={busy} onClick={() => setStatus(r, "cancelled")} className="rounded-xl px-3 py-2 text-xs font-semibold text-ink-subtle hover:text-danger-ink disabled:opacity-50">
                        {t("common.cancel")}
                      </button>
                    </>
                  )}
                  {CLOSED.includes(r.status) && (
                    <p className="flex items-center gap-1 text-[11px] text-ink-subtle">
                      <Clock className="size-3" aria-hidden /> {L.bookingStatusLabel(t, r.status)}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

"use client";

import { AlertTriangle, Bike, CalendarClock, Copy, Power, Save, ShoppingBag, UtensilsCrossed } from "lucide-react";
import { useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { Card, CardTitle, Field, ManagerOnly, Notice, PageHeader, Spinner, Toggle, errorText, inputClass } from "@/components/admin/ui";
import { computeStatus } from "@shared/components/store/StoreSettings";
import type { BranchSettingsRow } from "@shared/lib/branchSettings";
import { DAY_ORDER } from "@shared/lib/hours";
import { cn } from "@shared/lib/format";
import { site, type DayKey } from "@shared/config/site";
import { closurePhase, closureRange, dateKey, reopensLabel, type ClosureNotice } from "@shared/lib/closure";
import { apiPost } from "@/lib/api";
import { revalidateStorefront } from "@/lib/storefront";
import { useT } from "@/lib/i18n/I18nProvider";
import * as L from "@/lib/i18n/labels";

type DayForm = { closed: boolean; open: string; close: string };

interface Form {
  days: Record<DayKey, DayForm>;
  manual: BranchSettingsRow["manual_status"];
  manualNote: string;
  closureActive: boolean;
  closureTitle: string;
  closureMessage: string;
  closureReopen: string;
  closureStart: string;
  closureEnd: string;
  delivery: boolean;
  takeaway: boolean;
  dineIn: boolean;
  minOrder: string;
}

function toForm(row: BranchSettingsRow): Form {
  const days = Object.fromEntries(
    DAY_ORDER.map((d) => {
      const t = row.timings?.[d];
      return [d, { closed: !(t?.open && t?.close), open: t?.open ?? "12:00", close: t?.close ?? "23:00" }];
    })
  ) as Record<DayKey, DayForm>;
  return {
    days,
    manual: row.manual_status,
    manualNote: row.manual_status_note ?? "",
    closureActive: !!row.closure_notice?.is_active,
    closureTitle: row.closure_notice?.title ?? "",
    closureMessage: row.closure_notice?.message ?? "",
    closureReopen: row.closure_notice?.reopen_text ?? "",
    closureStart: row.closure_notice?.starts_on ?? "",
    closureEnd: row.closure_notice?.ends_on ?? "",
    delivery: row.accepts_delivery,
    takeaway: row.accepts_takeaway,
    dineIn: row.accepts_dine_in,
    minOrder: String(Number(row.min_order_amount) || 0),
  };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Spicy Garden /admin/timing: weekly hours, manual open/close, closure notice, services. */
export default function TimingPage() {
  const { branchSettings, storeSettings, reloadBranchSettings, isManager } = useAdmin();
  const t = useT();
  const dayName = (d: DayKey) => L.dayLabel(t, d);
  const [form, setForm] = useState<Form>(() => toForm(branchSettings));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const status = computeStatus(storeSettings, new Date());
  const today = dateKey(new Date(), site.timezone);
  // What the website will do with the notice as filled in (same rules as the database)
  const draft: ClosureNotice = {
    isActive: form.closureActive,
    startsOn: form.closureStart || undefined,
    endsOn: form.closureEnd || undefined,
    reopenText: form.closureReopen,
  };
  const draftPhase = closurePhase(draft, new Date(), site.timezone);
  const draftRange = closureRange(draft);
  const autoReopen = reopensLabel({ ...draft, reopenText: undefined });
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setDay = (d: DayKey, patch: Partial<DayForm>) => setForm((f) => ({ ...f, days: { ...f.days, [d]: { ...f.days[d], ...patch } } }));

  function copyToAll(from: DayKey) {
    setForm((f) => ({ ...f, days: Object.fromEntries(DAY_ORDER.map((d) => [d, { ...f.days[from] }])) as Record<DayKey, DayForm> }));
  }

  async function save() {
    setMessage(null);
    for (const d of DAY_ORDER) {
      const h = form.days[d];
      if (!h.closed && (!TIME.test(h.open) || !TIME.test(h.close))) return setMessage({ tone: "error", text: t("tm.errHours", { day: dayName(d) }) });
      if (!h.closed && h.open === h.close) return setMessage({ tone: "error", text: t("tm.errSame", { day: dayName(d) }) });
    }
    const min = Number(form.minOrder || 0);
    if (!Number.isFinite(min) || min < 0 || min > 100000) return setMessage({ tone: "error", text: t("tm.errMin") });
    if (!form.delivery && !form.takeaway && !form.dineIn) return setMessage({ tone: "error", text: t("tm.errOneType") });
    if (form.closureActive) {
      if (!form.closureStart || !form.closureEnd) return setMessage({ tone: "error", text: t("tm.errClosureDates") });
      if (form.closureEnd < form.closureStart) return setMessage({ tone: "error", text: t("tm.errClosureOrder") });
      if (form.closureEnd < today) return setMessage({ tone: "error", text: t("tm.errClosureEnded") });
      if (!form.closureMessage.trim()) return setMessage({ tone: "error", text: t("tm.errClosureMsg") });
    }

    setSaving(true);
    const timings = Object.fromEntries(DAY_ORDER.map((d) => [d, form.days[d].closed ? null : { open: form.days[d].open, close: form.days[d].close }]));
    try {
      await apiPost("settings/branch", {
        timings,
        manual_status: form.manual,
        manual_status_note: form.manualNote.trim().slice(0, 120) || null,
        closure_notice: {
          is_active: form.closureActive,
          title: form.closureTitle.trim().slice(0, 80) || undefined,
          message: form.closureMessage.trim().slice(0, 300) || undefined,
          reopen_text: form.closureReopen.trim().slice(0, 60) || undefined,
          starts_on: form.closureStart || undefined,
          ends_on: form.closureEnd || undefined,
        },
        accepts_delivery: form.delivery,
        accepts_takeaway: form.takeaway,
        accepts_dine_in: form.dineIn,
        min_order_amount: min,
      });
    } catch (err) {
      setSaving(false);
      return setMessage({ tone: "error", text: errorText(err) });
    }
    setSaving(false);
    const [, refreshed] = await Promise.all([reloadBranchSettings(), revalidateStorefront(["storefront"])]);
    setMessage(refreshed ? { tone: "success", text: t("tm.saved") } : { tone: "error", text: t("save.refreshFailed") });
  }

  const disabled = !isManager || saving;

  return (
    <div>
      <PageHeader
        title={t("nav.timing")}
        description={t("tm.description")}
        actions={
          <button type="button" onClick={() => void save()} disabled={disabled} className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover disabled:opacity-60">
            {saving ? <Spinner /> : <Save className="size-4" aria-hidden />} {t("save.saveChanges")}
          </button>
        }
      />

      <div className="space-y-4">
        {!isManager && <ManagerOnly />}
        {message && <Notice tone={message.tone}>{message.text}</Notice>}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Live status / manual override */}
          <Card>
            <CardTitle icon={<Power className="size-4 text-brand-text" aria-hidden />}>{t("tm.openClosed")}</CardTitle>
            <p className={cn("mb-3 rounded-xl px-3 py-2 text-sm font-semibold", status.state === "closed" ? "bg-danger-soft text-danger-ink" : "bg-success-soft text-success-ink")}>
              {t("tm.rightNow", { status: L.storeStatusText(t, status).label })}
              {status.detail ? ` · ${L.storeStatusText(t, status).detail}` : ""}
            </p>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("tm.statusMode")}>
              {(
                [
                  ["auto", "tm.auto"],
                  ["open", "tm.forceOpen"],
                  ["closed", "tm.forceClosed"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={form.manual === value}
                  disabled={disabled}
                  onClick={() => set("manual", value)}
                  className={cn(
                    "rounded-xl border px-2 py-2.5 text-xs font-bold transition disabled:opacity-60",
                    form.manual === value
                      ? value === "closed"
                        ? "border-danger bg-danger-soft text-danger-ink"
                        : value === "open"
                          ? "border-success bg-success-soft text-success-ink"
                          : "border-brand bg-brand-soft text-brand-soft-ink"
                      : "border-line text-ink-muted hover:bg-surface-2"
                  )}
                >
                  {t(label)}
                </button>
              ))}
            </div>
            {form.manual !== "auto" && (
              <Field label={t("tm.manualNote")} htmlFor="manual-note" className="mt-3">
                <input id="manual-note" value={form.manualNote} onChange={(e) => set("manualNote", e.target.value)} maxLength={120} disabled={disabled} placeholder={t("tm.manualNotePlaceholder")} className={inputClass} />
              </Field>
            )}
            <p className="mt-3 text-xs text-ink-subtle">{t("tm.closedHint")}</p>
          </Card>

          {/* Closure notice */}
          <Card>
            <CardTitle icon={<AlertTriangle className="size-4 text-warning-ink" aria-hidden />} action={<Toggle checked={form.closureActive} onChange={(v) => set("closureActive", v)} label={t("tm.showClosure")} disabled={disabled} />}>
              {t("tm.closure")}
            </CardTitle>
            <p className="mb-3 text-xs text-ink-muted">
              {t("tm.closureHint")}
            </p>
            {form.closureActive && draftRange && (
              <p
                className={cn(
                  "mb-3 rounded-lg px-2.5 py-1.5 text-xs font-semibold",
                  draftPhase === "closed" ? "bg-danger-soft text-danger-ink" : draftPhase === "upcoming" ? "bg-warning-soft text-warning-ink" : "bg-surface-2 text-ink-muted"
                )}
              >
                {draftPhase === "closed"
                  ? t("tm.closedNow", { range: draftRange, when: reopensLabel(draft) ?? t("tm.afterThat") })
                  : draftPhase === "upcoming"
                    ? t("tm.upcoming", { range: draftRange, when: reopensLabel(draft) ?? t("tm.afterThat") })
                    : t("tm.passed")}
              </p>
            )}
            <div className={cn("space-y-3", !form.closureActive && "opacity-60")}>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t("tm.closedFrom")} htmlFor="cl-start">
                  <input id="cl-start" type="date" value={form.closureStart} min={today} onChange={(e) => set("closureStart", e.target.value)} disabled={disabled} className={inputClass} />
                </Field>
                <Field label={t("tm.closedUntil")} htmlFor="cl-end">
                  <input id="cl-end" type="date" value={form.closureEnd} min={form.closureStart || today} onChange={(e) => set("closureEnd", e.target.value)} disabled={disabled} className={inputClass} />
                </Field>
              </div>
              <Field label={t("tm.title")} htmlFor="cl-title">
                <input id="cl-title" value={form.closureTitle} onChange={(e) => set("closureTitle", e.target.value)} maxLength={80} disabled={disabled} placeholder={t("tm.titlePlaceholder")} className={inputClass} />
              </Field>
              <Field label={t("tm.message")} htmlFor="cl-msg">
                <textarea id="cl-msg" value={form.closureMessage} onChange={(e) => set("closureMessage", e.target.value)} maxLength={300} rows={2} disabled={disabled} placeholder={t("tm.messagePlaceholder")} className={inputClass} />
              </Field>
              <Field label={t("tm.reopenNote")} hint={autoReopen ? t("tm.reopenAuto", { when: autoReopen }) : t("tm.reopenShown")} htmlFor="cl-reopen">
                <input id="cl-reopen" value={form.closureReopen} onChange={(e) => set("closureReopen", e.target.value)} maxLength={60} disabled={disabled} placeholder={autoReopen ?? "on Monday at 12 pm"} className={inputClass} />
              </Field>
            </div>
          </Card>
        </div>

        {/* Weekly hours */}
        <Card>
          <CardTitle icon={<CalendarClock className="size-4 text-brand-text" aria-hidden />}>{t("tm.weekly")}</CardTitle>
          <p className="mb-3 text-xs text-ink-muted">{t("tm.weeklyHint")}</p>
          <div className="divide-y divide-line">
            {DAY_ORDER.map((d) => {
              const h = form.days[d];
              return (
                <div key={d} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className="w-24 text-sm font-semibold text-ink">{dayName(d)}</span>
                  <label className="flex items-center gap-2 text-xs text-ink-muted">
                    <Toggle size="sm" checked={!h.closed} onChange={(v) => setDay(d, { closed: !v })} label={t("tm.dayOpen", { day: dayName(d) })} disabled={disabled} />
                    {h.closed ? t("store.closed") : t("store.open")}
                  </label>
                  {!h.closed && (
                    <div className="flex items-center gap-2">
                      <input type="time" value={h.open} onChange={(e) => setDay(d, { open: e.target.value })} disabled={disabled} aria-label={t("tm.dayOpens", { day: dayName(d) })} className={cn(inputClass, "w-32")} />
                      <span className="text-xs text-ink-subtle">{t("range.to")}</span>
                      <input type="time" value={h.close} onChange={(e) => setDay(d, { close: e.target.value })} disabled={disabled} aria-label={t("tm.dayCloses", { day: dayName(d) })} className={cn(inputClass, "w-32")} />
                    </div>
                  )}
                  <button type="button" onClick={() => copyToAll(d)} disabled={disabled} className="ml-auto flex items-center gap-1 text-[11px] font-semibold text-ink-subtle hover:text-brand-text disabled:opacity-50">
                    <Copy className="size-3" aria-hidden /> {t("tm.copyAll")}
                  </button>
                </div>
              );
            })}
          </div>
        </Card>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardTitle icon={<ShoppingBag className="size-4 text-brand-text" aria-hidden />}>{t("tm.orderTypes")}</CardTitle>
            <div className="space-y-3">
              {(
                [
                  ["delivery", "tm.homeDelivery", Bike],
                  ["takeaway", "orderType.takeaway", ShoppingBag],
                  ["dineIn", "tm.dineInTable", UtensilsCrossed],
                ] as const
              ).map(([key, label, Icon]) => (
                <div key={key} className="flex items-center justify-between rounded-xl border border-line p-3">
                  <span className="flex items-center gap-2 text-sm font-medium text-ink">
                    <Icon className="size-4 text-ink-subtle" aria-hidden /> {t(label)}
                  </span>
                  <Toggle checked={form[key]} onChange={(v) => set(key, v)} label={t(label)} disabled={disabled} />
                </div>
              ))}
              <Field label={t("tm.minOrder")} htmlFor="min-order" hint={t("tm.noMin")}>
                <input id="min-order" type="number" min={0} step={1} value={form.minOrder} onChange={(e) => set("minOrder", e.target.value)} disabled={disabled} className={inputClass} />
              </Field>
            </div>
          </Card>

        </div>
      </div>
    </div>
  );
}

"use client";

import { AlertTriangle, Bike, Receipt, CalendarClock, Copy, Power, Save, ShoppingBag, UtensilsCrossed, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { Card, CardTitle, Field, ManagerOnly, Notice, PageHeader, Spinner, Toggle, errorText, inputClass } from "@/components/admin/ui";
import { computeStatus } from "@shared/components/store/StoreSettings";
import type { BranchSettingsRow } from "@shared/lib/branchSettings";
import { DAY_LABEL, DAY_ORDER } from "@shared/lib/hours";
import { cn } from "@shared/lib/format";
import { site, type DayKey } from "@shared/config/site";
import { closurePhase, closureRange, dateKey, reopensLabel, type ClosureNotice } from "@shared/lib/closure";
import { apiGet, apiPost } from "@/lib/api";
import { REFRESH_FAILED, revalidateStorefront } from "@/lib/storefront";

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
  upi: string;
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
    upi: row.upi_vpa ?? "",
  };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const VPA = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

/** Spicy Garden /admin/timing: weekly hours, manual open/close, closure notice, services, payments. */
export default function TimingPage() {
  const { branchSettings, storeSettings, reloadBranchSettings, isManager, isOwner, role, billing } = useAdmin();
  // GST on website orders (cafe-wide, owner only; null = migration 0016 not run yet)
  const [webGst, setWebGst] = useState<boolean | null | undefined>(undefined);
  const [gstSaving, setGstSaving] = useState(false);
  useEffect(() => {
    let live = true;
    apiGet<{ webGst: boolean | null }>("settings/web-gst")
      .then((r) => live && setWebGst(r.webGst))
      .catch(() => live && setWebGst(null));
    return () => {
      live = false;
    };
  }, []);

  async function toggleWebGst(on: boolean) {
    setMessage(null);
    setGstSaving(true);
    try {
      await apiPost("settings/web-gst", { enabled: on });
      setWebGst(on);
      const refreshed = await revalidateStorefront(["storefront"]);
      setMessage(
        refreshed
          ? { tone: "success", text: billing.gstInclusive
                ? on ? "Website bills now show the GST included in the prices." : "Website bills no longer show GST."
                : on ? "GST is now added to website orders." : "Website orders no longer add GST." }
          : { tone: "error", text: REFRESH_FAILED }
      );
    } catch (e) {
      setMessage({ tone: "error", text: errorText(e) });
    } finally {
      setGstSaving(false);
    }
  }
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
      const t = form.days[d];
      if (!t.closed && (!TIME.test(t.open) || !TIME.test(t.close))) return setMessage({ tone: "error", text: `Check the hours for ${DAY_LABEL[d]}.` });
      if (!t.closed && t.open === t.close) return setMessage({ tone: "error", text: `${DAY_LABEL[d]}: opening and closing time can't be the same.` });
    }
    const min = Number(form.minOrder || 0);
    if (!Number.isFinite(min) || min < 0 || min > 100000) return setMessage({ tone: "error", text: "Minimum order must be a positive amount." });
    if (isOwner && form.upi && !VPA.test(form.upi.trim())) return setMessage({ tone: "error", text: "The UPI ID looks wrong (example: floresta@okaxis)." });
    if (!form.delivery && !form.takeaway && !form.dineIn) return setMessage({ tone: "error", text: "Keep at least one order type switched on." });
    if (form.closureActive) {
      if (!form.closureStart || !form.closureEnd) return setMessage({ tone: "error", text: "Choose the first and last day of the closure." });
      if (form.closureEnd < form.closureStart) return setMessage({ tone: "error", text: "The closure's last day can't be before its first day." });
      if (form.closureEnd < today) return setMessage({ tone: "error", text: "That closure has already ended. Pick new dates or switch the notice off." });
      if (!form.closureMessage.trim()) return setMessage({ tone: "error", text: "Write a short message for the closure notice." });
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
        // Only an owner may change the UPI ID (the database refuses anyone else)
        ...(isOwner ? { upi_vpa: form.upi.trim() || null } : {}),
      });
    } catch (err) {
      setSaving(false);
      return setMessage({ tone: "error", text: errorText(err) });
    }
    setSaving(false);
    const [, refreshed] = await Promise.all([reloadBranchSettings(), revalidateStorefront(["storefront"])]);
    setMessage(refreshed ? { tone: "success", text: "Saved. The website shows the new timings and status right away." } : { tone: "error", text: REFRESH_FAILED });
  }

  const disabled = !isManager || saving;

  return (
    <div>
      <PageHeader
        title="Timings & Status"
        description="Opening hours, open/closed override, closure notice and what customers can order."
        actions={
          <button type="button" onClick={() => void save()} disabled={disabled} className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover disabled:opacity-60">
            {saving ? <Spinner /> : <Save className="size-4" aria-hidden />} Save changes
          </button>
        }
      />

      <div className="space-y-4">
        {!isManager && <ManagerOnly />}
        {message && <Notice tone={message.tone}>{message.text}</Notice>}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Live status / manual override */}
          <Card>
            <CardTitle icon={<Power className="size-4 text-brand-text" aria-hidden />}>Open / closed</CardTitle>
            <p className={cn("mb-3 rounded-xl px-3 py-2 text-sm font-semibold", status.state === "closed" ? "bg-danger-soft text-danger-ink" : "bg-success-soft text-success-ink")}>
              Right now: {status.label}
              {status.detail ? ` · ${status.detail}` : ""}
            </p>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Status mode">
              {(
                [
                  ["auto", "Follow timings"],
                  ["open", "Force open"],
                  ["closed", "Force closed"],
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
                  {label}
                </button>
              ))}
            </div>
            {form.manual !== "auto" && (
              <Field label="Short note shown next to the status (optional)" htmlFor="manual-note" className="mt-3">
                <input id="manual-note" value={form.manualNote} onChange={(e) => set("manualNote", e.target.value)} maxLength={120} disabled={disabled} placeholder="e.g. back at 6 pm" className={inputClass} />
              </Field>
            )}
            <p className="mt-3 text-xs text-ink-subtle">When the store is closed, the website still shows the menu but online orders are refused.</p>
          </Card>

          {/* Closure notice */}
          <Card>
            <CardTitle icon={<AlertTriangle className="size-4 text-warning-ink" aria-hidden />} action={<Toggle checked={form.closureActive} onChange={(v) => set("closureActive", v)} label="Show closure notice" disabled={disabled} />}>
              Closure notice
            </CardTitle>
            <p className="mb-3 text-xs text-ink-muted">
              For holidays or maintenance. The website shows a banner from now on, and online orders are closed only on the dates below. After the last day the notice disappears by itself.
            </p>
            {form.closureActive && draftRange && (
              <p
                className={cn(
                  "mb-3 rounded-lg px-2.5 py-1.5 text-xs font-semibold",
                  draftPhase === "closed" ? "bg-danger-soft text-danger-ink" : draftPhase === "upcoming" ? "bg-warning-soft text-warning-ink" : "bg-surface-2 text-ink-muted"
                )}
              >
                {draftPhase === "closed"
                  ? `Closed now (${draftRange}): online orders are paused. Reopening ${reopensLabel(draft) ?? "after that"}.`
                  : draftPhase === "upcoming"
                    ? `Banner shows now. Orders close ${draftRange} and reopen ${reopensLabel(draft) ?? "after that"}.`
                    : "These dates have passed: the notice is hidden and ordering is normal."}
              </p>
            )}
            <div className={cn("space-y-3", !form.closureActive && "opacity-60")}>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Closed from (first day)" htmlFor="cl-start">
                  <input id="cl-start" type="date" value={form.closureStart} min={today} onChange={(e) => set("closureStart", e.target.value)} disabled={disabled} className={inputClass} />
                </Field>
                <Field label="Closed until (last day)" htmlFor="cl-end">
                  <input id="cl-end" type="date" value={form.closureEnd} min={form.closureStart || today} onChange={(e) => set("closureEnd", e.target.value)} disabled={disabled} className={inputClass} />
                </Field>
              </div>
              <Field label="Title" htmlFor="cl-title">
                <input id="cl-title" value={form.closureTitle} onChange={(e) => set("closureTitle", e.target.value)} maxLength={80} disabled={disabled} placeholder="Closed for Durga Puja" className={inputClass} />
              </Field>
              <Field label="Message" htmlFor="cl-msg">
                <textarea id="cl-msg" value={form.closureMessage} onChange={(e) => set("closureMessage", e.target.value)} maxLength={300} rows={2} disabled={disabled} placeholder="We're taking a short break and will be back soon." className={inputClass} />
              </Field>
              <Field label="Reopening note (optional)" hint={autoReopen ? `Leave empty to show “reopens ${autoReopen}”.` : "Shown as “reopens …”."} htmlFor="cl-reopen">
                <input id="cl-reopen" value={form.closureReopen} onChange={(e) => set("closureReopen", e.target.value)} maxLength={60} disabled={disabled} placeholder={autoReopen ?? "on Monday at 12 pm"} className={inputClass} />
              </Field>
            </div>
          </Card>
        </div>

        {/* Weekly hours */}
        <Card>
          <CardTitle icon={<CalendarClock className="size-4 text-brand-text" aria-hidden />}>Weekly opening hours</CardTitle>
          <p className="mb-3 text-xs text-ink-muted">Times are in India time. A closing time earlier than the opening time means the cafe closes after midnight.</p>
          <div className="divide-y divide-line">
            {DAY_ORDER.map((d) => {
              const t = form.days[d];
              return (
                <div key={d} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className="w-24 text-sm font-semibold text-ink">{DAY_LABEL[d]}</span>
                  <label className="flex items-center gap-2 text-xs text-ink-muted">
                    <Toggle size="sm" checked={!t.closed} onChange={(v) => setDay(d, { closed: !v })} label={`${DAY_LABEL[d]} open`} disabled={disabled} />
                    {t.closed ? "Closed" : "Open"}
                  </label>
                  {!t.closed && (
                    <div className="flex items-center gap-2">
                      <input type="time" value={t.open} onChange={(e) => setDay(d, { open: e.target.value })} disabled={disabled} aria-label={`${DAY_LABEL[d]} opens`} className={cn(inputClass, "w-32")} />
                      <span className="text-xs text-ink-subtle">to</span>
                      <input type="time" value={t.close} onChange={(e) => setDay(d, { close: e.target.value })} disabled={disabled} aria-label={`${DAY_LABEL[d]} closes`} className={cn(inputClass, "w-32")} />
                    </div>
                  )}
                  <button type="button" onClick={() => copyToAll(d)} disabled={disabled} className="ml-auto flex items-center gap-1 text-[11px] font-semibold text-ink-subtle hover:text-brand-text disabled:opacity-50">
                    <Copy className="size-3" aria-hidden /> Copy to all days
                  </button>
                </div>
              );
            })}
          </div>
        </Card>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardTitle icon={<ShoppingBag className="size-4 text-brand-text" aria-hidden />}>Order types</CardTitle>
            <div className="space-y-3">
              {(
                [
                  ["delivery", "Home delivery", Bike],
                  ["takeaway", "Takeaway", ShoppingBag],
                  ["dineIn", "Dine-in (order at the table)", UtensilsCrossed],
                ] as const
              ).map(([key, label, Icon]) => (
                <div key={key} className="flex items-center justify-between rounded-xl border border-line p-3">
                  <span className="flex items-center gap-2 text-sm font-medium text-ink">
                    <Icon className="size-4 text-ink-subtle" aria-hidden /> {label}
                  </span>
                  <Toggle checked={form[key]} onChange={(v) => set(key, v)} label={label} disabled={disabled} />
                </div>
              ))}
              <Field label="Minimum order amount (₹)" htmlFor="min-order" hint="0 = no minimum">
                <input id="min-order" type="number" min={0} step={1} value={form.minOrder} onChange={(e) => set("minOrder", e.target.value)} disabled={disabled} className={inputClass} />
              </Field>
            </div>
          </Card>

          <Card>
            <CardTitle icon={<Wallet className="size-4 text-brand-text" aria-hidden />}>UPI payments</CardTitle>
            <Field label="UPI ID (VPA)" htmlFor="upi" hint="Customers who pick UPI get a “Pay with UPI” button for the exact amount after ordering. Leave empty to collect payment on delivery.">
              <input id="upi" value={form.upi} onChange={(e) => set("upi", e.target.value)} disabled={disabled || !isOwner} placeholder="floresta@okaxis" autoComplete="off" className={cn(inputClass, "font-mono")} />
            </Field>
            <p className="mt-3 text-xs text-ink-subtle">
              Mark UPI orders as paid in Orders after you see the money arrive. The website never confirms payments by itself.
              {!isOwner && " Only the owner can change the UPI ID."}
            </p>
          </Card>

          <Card>
            <CardTitle
              icon={<Receipt className="size-4 text-brand-text" aria-hidden />}
              action={
                webGst !== null && webGst !== undefined ? (
                  <Toggle checked={webGst} onChange={(v) => void toggleWebGst(v)} label={billing.gstInclusive ? "Show GST on website bills" : "Add GST to website orders"} disabled={role !== "owner" || gstSaving} />
                ) : undefined
              }
            >
              GST on website orders
            </CardTitle>
            {webGst === null ? (
              <p className="text-sm text-ink-muted">Run migration 20261208000016_web_orders_gst.sql in Supabase to switch this on.</p>
            ) : (
              <p className="text-sm text-ink-muted">
                {billing.gstInclusive ? (
                  <>
                    {webGst ? "On" : "Off"}: menu prices <strong>include</strong> GST, so nothing is ever added to the price. When on, website bills show the CGST 2.5% +
                    SGST 2.5% contained in the total.
                  </>
                ) : (
                  <>
                    {webGst ? "On" : "Off"}: website orders {webGst ? "add" : "don't add"} CGST 2.5% + SGST 2.5% on the bill after any coupon. Customers see it in the order
                    tray before ordering. Counter orders keep their own “Add GST” choice.
                  </>
                )}{" "}
                {billing.invoiceOnDemand
                  ? "Tax-invoice numbers are issued when staff press “Generate bill” on an order."
                  : "Each GST order gets an invoice number when it is placed."}
                {role !== "owner" && " Only the owner can change this."}
              </p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

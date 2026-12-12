"use client";

import {
  CalendarRange,
  Pencil,
  Plus,
  Repeat,
  Sparkles,
  Ticket,
  Trash2,
} from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import {
  EmptyState,
  Field,
  Loading,
  ManagerOnly,
  Notice,
  PageHeader,
  Spinner,
  Toggle,
  errorText,
  inputClass,
  useLoader,
} from "@/components/admin/ui";
import { Modal } from "@shared/components/ui/Modal";
import { fmtDateTime, num, type OfferRow } from "@/lib/admin/types";
import { cn, formatINR } from "@shared/lib/format";
import {
  REFRESH_FAILED,
  revalidateStorefront,
} from "@/lib/storefront";
import { apiGet, apiPost } from "@/lib/api";
import { WEEKDAYS, describeSchedule, offerWindow } from "@shared/lib/offerSchedule";

interface OfferForm {
  id?: string;
  title: string;
  tagline: string;
  description: string;
  discount_type: OfferRow["discount_type"];
  discount_value: string;
  max_discount: string;
  coupon_code: string;
  min_order_amount: string;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  cta_text: string;
  cta_href: string;
  repeat: Repeat;
  days: number[];
  timed: boolean;
  daily_from: string;
  daily_to: string;
  /** The offer already had schedule columns (so they are saved even when cleared) */
  hadSchedule: boolean;
}

type Repeat = "none" | "daily" | "weekend" | "weekdays" | "custom";
const REPEAT_DAYS: Record<Exclude<Repeat, "none" | "custom">, number[]> = {
  daily: [1, 2, 3, 4, 5, 6, 7],
  weekend: [6, 7],
  weekdays: [1, 2, 3, 4, 5],
};

function repeatOf(days: number[] | null | undefined, timed: boolean): Repeat {
  if (!days?.length) return timed ? "daily" : "none";
  const key = [...days].sort().join("");
  return key === "1234567"
    ? "daily"
    : key === "67"
      ? "weekend"
      : key === "12345"
        ? "weekdays"
        : "custom";
}

const scheduleOf = (
  o: Pick<OfferRow, "repeat_days" | "daily_from" | "daily_to">,
) => ({
  repeatDays: o.repeat_days ?? null,
  dailyFrom: o.daily_from ?? null,
  dailyTo: o.daily_to ?? null,
});

/** datetime-local value in India time ↔ ISO */
const IST = 330 * 60 * 1000;
const toLocalInput = (iso: string) =>
  new Date(new Date(iso).getTime() + IST).toISOString().slice(0, 16);
const fromLocalInput = (v: string) =>
  new Date(new Date(`${v}:00Z`).getTime() - IST).toISOString();

function blank(): OfferForm {
  const now = new Date();
  return {
    title: "",
    tagline: "Limited-time special",
    description: "",
    discount_type: "percentage",
    discount_value: "10",
    max_discount: "",
    coupon_code: "",
    min_order_amount: "0",
    starts_at: toLocalInput(now.toISOString()),
    ends_at: toLocalInput(
      new Date(now.getTime() + 7 * 86_400_000).toISOString(),
    ),
    is_active: true,
    cta_text: "Order now",
    cta_href: "#menu",
    repeat: "none",
    days: [6, 7],
    timed: false,
    daily_from: "18:00",
    daily_to: "22:00",
    hadSchedule: false,
  };
}

function toForm(o: OfferRow): OfferForm {
  return {
    id: o.id,
    title: o.title,
    tagline: o.tagline ?? "",
    description: o.description,
    discount_type: o.discount_type,
    discount_value: String(num(o.discount_value)),
    max_discount: o.max_discount == null ? "" : String(num(o.max_discount)),
    coupon_code: o.coupon_code ?? "",
    min_order_amount: String(num(o.min_order_amount)),
    starts_at: toLocalInput(o.starts_at),
    ends_at: toLocalInput(o.ends_at),
    is_active: o.is_active,
    cta_text: o.cta_text,
    cta_href: o.cta_href,
    repeat: repeatOf(o.repeat_days, !!o.daily_from),
    days: o.repeat_days?.length ? [...o.repeat_days] : [6, 7],
    timed: !!o.daily_from,
    daily_from: o.daily_from?.slice(0, 5) ?? "18:00",
    daily_to: o.daily_to?.slice(0, 5) ?? "22:00",
    hadSchedule: o.repeat_days !== undefined,
  };
}

function offerState(o: OfferRow, now: number): { label: string; tone: string } {
  if (!o.is_active)
    return { label: "Paused", tone: "bg-surface-2 text-ink-muted" };
  if (new Date(o.ends_at).getTime() <= now)
    return { label: "Ended", tone: "bg-surface-2 text-ink-muted" };
  if (new Date(o.starts_at).getTime() > now)
    return { label: "Announced", tone: "bg-info-soft text-info-ink" };
  const w = offerWindow(
    scheduleOf(o),
    new Date(o.starts_at).getTime(),
    new Date(o.ends_at).getTime(),
    now,
  );
  if (!w) return { label: "Ended", tone: "bg-surface-2 text-ink-muted" };
  if (!w.open)
    return {
      label: "Live · waiting for its time",
      tone: "bg-info-soft text-info-ink",
    };
  return { label: "Live", tone: "bg-success-soft text-success-ink" };
}

const discountText = (o: Pick<OfferRow, "discount_type" | "discount_value">) =>
  o.discount_type === "percentage"
    ? `${num(o.discount_value)}% off`
    : o.discount_type === "flat"
      ? `${formatINR(num(o.discount_value))} off`
      : "No discount (banner only)";

/** Spicy Garden /admin/offers: the website's offer banner and coupon codes (the database applies the discount). */
export default function OffersPage() {
  const { isManager } = useAdmin();
  const [offers, setOffers] = useState<OfferRow[] | null>(null);
  const [editing, setEditing] = useState<OfferForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      setOffers((await apiGet<{ offers: OfferRow[] }>("offers")).offers);
    } catch (err) {
      setMessage({ tone: "error", text: errorText(err) });
    }
  }, []);

  useLoader(load);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setFormError(null);
    const f = editing;
    const value = Number(f.discount_value || 0);
    const min = Number(f.min_order_amount || 0);
    const max = f.max_discount ? Number(f.max_discount) : null;
    const code = f.coupon_code.trim().toUpperCase();
    if (f.title.trim().length < 3)
      return setFormError("Give the offer a title.");
    if (f.discount_type === "percentage" && (value <= 0 || value > 100))
      return setFormError("Percentage must be between 1 and 100.");
    if (f.discount_type === "flat" && value <= 0)
      return setFormError("Enter the discount amount.");
    if (code && !/^[A-Z0-9]{3,32}$/.test(code))
      return setFormError(
        "Coupon codes use 3–32 letters or numbers, no spaces.",
      );
    if (!f.starts_at || !f.ends_at || f.ends_at <= f.starts_at)
      return setFormError("The offer must end after it starts.");
    if (!/^(#[a-z0-9-]+|\/[a-z0-9/#?=&-]*)$/i.test(f.cta_href.trim()))
      return setFormError(
        "Button link must be a section like #menu or a page path like /.",
      );
    const repeatDays =
      f.repeat === "none"
        ? null
        : f.repeat === "custom"
          ? [...f.days].sort()
          : REPEAT_DAYS[f.repeat];
    if (f.repeat === "custom" && !f.days.length)
      return setFormError("Pick at least one day for the offer to repeat on.");
    const timed = f.repeat !== "none" && f.timed;
    if (timed && !(f.daily_from && f.daily_to && f.daily_to > f.daily_from))
      return setFormError(
        "The daily end time must be after the start time (same day).",
      );
    // Saved only when used or when clearing an existing schedule, so this page still works before migration 0018
    const schedule =
      repeatDays || f.hadSchedule
        ? {
            repeat_days: repeatDays,
            daily_from: timed ? f.daily_from : null,
            daily_to: timed ? f.daily_to : null,
          }
        : {};

    const row = {
      title: f.title.trim().slice(0, 100),
      tagline: f.tagline.trim().slice(0, 60) || null,
      description: f.description.trim().slice(0, 400),
      discount_type: f.discount_type,
      discount_value: f.discount_type === "none" ? 0 : value,
      max_discount: f.discount_type === "percentage" ? max : null,
      coupon_code: code || null,
      min_order_amount: Math.max(0, min),
      starts_at: fromLocalInput(f.starts_at),
      ends_at: fromLocalInput(f.ends_at),
      is_active: f.is_active,
      cta_text: f.cta_text.trim().slice(0, 30) || "Order now",
      cta_href: f.cta_href.trim(),
      ...schedule,
    };
    setSaving(true);
    try {
      await apiPost("offers/save", { id: f.id || null, row });
    } catch (err) {
      setSaving(false);
      return setFormError(errorText(err));
    }
    setSaving(false);
    setEditing(null);
    const [, refreshed] = await Promise.all([
      load(),
      revalidateStorefront(["offers"]),
    ]);
    setMessage(
      refreshed
        ? { tone: "success", text: f.id ? "Offer updated." : "Offer created." }
        : { tone: "error", text: REFRESH_FAILED },
    );
  }

  async function toggle(o: OfferRow, active: boolean) {
    try {
      await apiPost("offers/active", { id: o.id, active });
    } catch (err) {
      return setMessage({ tone: "error", text: errorText(err) });
    }
    setOffers(
      (list) =>
        list?.map((x) => (x.id === o.id ? { ...x, is_active: active } : x)) ??
        null,
    );
    if (!(await revalidateStorefront(["offers"])))
      setMessage({ tone: "error", text: REFRESH_FAILED });
  }

  async function remove(o: OfferRow) {
    if (
      !window.confirm(
        `Delete “${o.title}”? Past orders keep their discount, but the coupon stops working.`,
      )
    )
      return;
    try {
      await apiPost("offers/delete", { id: o.id });
    } catch (err) {
      return setMessage({ tone: "error", text: errorText(err) });
    }
    setOffers((list) => list?.filter((x) => x.id !== o.id) ?? null);
    if (!(await revalidateStorefront(["offers"])))
      setMessage({ tone: "error", text: REFRESH_FAILED });
  }

  const set = <K extends keyof OfferForm>(k: K, v: OfferForm[K]) =>
    setEditing((f) => (f ? { ...f, [k]: v } : f));

  return (
    <div>
      <PageHeader
        title="Special Offers"
        description="An active offer shows as a banner on the website as soon as you save it. Before its start time it reads “Coming soon” with a countdown; the coupon only works between the start and end times."
        actions={
          isManager && (
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setEditing(blank());
              }}
              className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover"
            >
              <Plus className="size-4" aria-hidden /> New offer
            </button>
          )
        }
      />
      <div className="space-y-4">
        {!isManager && <ManagerOnly />}
        {message && <Notice tone={message.tone}>{message.text}</Notice>}

        {!offers ? (
          <Loading />
        ) : offers.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="size-6" aria-hidden />}
            title="No offers yet"
          >
            Create one to show a banner on the website, with or without a coupon
            code.
          </EmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {offers.map((o) => {
              const st = offerState(o, now);
              return (
                <article
                  key={o.id}
                  className="flex flex-col rounded-2xl border border-line bg-surface p-4 shadow-card"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                          st.tone,
                        )}
                      >
                        {st.label}
                      </span>
                      <h2 className="mt-2 font-display text-lg font-semibold text-ink">
                        {o.title}
                      </h2>
                      {o.tagline && (
                        <p className="text-xs font-semibold text-accent-text">
                          {o.tagline}
                        </p>
                      )}
                    </div>
                    {isManager && (
                      <Toggle
                        checked={o.is_active}
                        onChange={(v) => void toggle(o, v)}
                        label={`${o.title} active`}
                      />
                    )}
                  </div>
                  {o.description && (
                    <p className="mt-2 text-sm text-ink-muted">
                      {o.description}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    <span className="rounded-lg bg-accent-soft px-2 py-1 font-bold text-accent-soft-ink">
                      {discountText(o)}
                      {o.max_discount != null &&
                      o.discount_type === "percentage"
                        ? ` · up to ${formatINR(num(o.max_discount))}`
                        : ""}
                    </span>
                    {o.coupon_code && (
                      <span className="flex items-center gap-1 rounded-lg bg-surface-2 px-2 py-1 font-mono font-bold text-ink">
                        <Ticket className="size-3" aria-hidden />{" "}
                        {o.coupon_code}
                      </span>
                    )}
                    {num(o.min_order_amount) > 0 && (
                      <span className="rounded-lg bg-surface-2 px-2 py-1 font-semibold text-ink-muted">
                        Min {formatINR(num(o.min_order_amount))}
                      </span>
                    )}
                  </div>
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-subtle">
                    <CalendarRange className="size-3.5" aria-hidden />{" "}
                    {fmtDateTime(o.starts_at)} → {fmtDateTime(o.ends_at)}
                  </p>
                  {describeSchedule(scheduleOf(o)) && (
                    <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-ink-muted">
                      <Repeat className="size-3.5" aria-hidden />{" "}
                      {describeSchedule(scheduleOf(o))}
                    </p>
                  )}
                  {isManager && (
                    <div className="mt-4 flex gap-2 border-t border-line pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setFormError(null);
                          setEditing(toForm(o));
                        }}
                        className="flex items-center gap-1.5 rounded-xl border border-line-strong px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-2"
                      >
                        <Pencil className="size-3.5" aria-hidden /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(o)}
                        className="ml-auto flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-danger-ink hover:bg-danger-soft"
                      >
                        <Trash2 className="size-3.5" aria-hidden /> Delete
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        labelledBy="offer-form-title"
        size="xl"
      >
        {editing && (
          <form onSubmit={save} className="flex min-h-0 flex-col">
            <h2
              id="offer-form-title"
              className="mb-4 pr-10 font-display text-xl font-semibold text-ink"
            >
              {editing.id ? "Edit offer" : "New offer"}
            </h2>
            <div className="-mx-1 grid min-h-0 grid-cols-1 gap-3 overflow-y-auto px-1 pb-1 sm:grid-cols-2">
              <Field label="Title" htmlFor="of-title" className="sm:col-span-2">
                <input
                  id="of-title"
                  value={editing.title}
                  onChange={(e) => set("title", e.target.value)}
                  maxLength={100}
                  required
                  placeholder="Weekend Canopy Feast"
                  className={inputClass}
                />
              </Field>
              <Field label="Small label above the title" htmlFor="of-tag">
                <input
                  id="of-tag"
                  value={editing.tagline}
                  onChange={(e) => set("tagline", e.target.value)}
                  maxLength={60}
                  className={inputClass}
                />
              </Field>
              <Field
                label="Coupon code (optional)"
                htmlFor="of-code"
                hint="Without a code, the banner is just an announcement."
              >
                <input
                  id="of-code"
                  value={editing.coupon_code}
                  onChange={(e) =>
                    set(
                      "coupon_code",
                      e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""),
                    )
                  }
                  maxLength={32}
                  placeholder="CANOPY15"
                  className={cn(inputClass, "font-mono uppercase")}
                />
              </Field>
              <Field
                label="Description"
                htmlFor="of-desc"
                className="sm:col-span-2"
              >
                <textarea
                  id="of-desc"
                  value={editing.description}
                  onChange={(e) => set("description", e.target.value)}
                  maxLength={400}
                  rows={2}
                  className={inputClass}
                />
              </Field>
              <Field label="Discount type" htmlFor="of-type">
                <select
                  id="of-type"
                  value={editing.discount_type}
                  onChange={(e) =>
                    set(
                      "discount_type",
                      e.target.value as OfferForm["discount_type"],
                    )
                  }
                  className={inputClass}
                >
                  <option value="percentage">Percentage off</option>
                  <option value="flat">Flat ₹ off</option>
                  <option value="none">No discount (banner only)</option>
                </select>
              </Field>
              {editing.discount_type !== "none" && (
                <Field
                  label={
                    editing.discount_type === "percentage"
                      ? "Percent off"
                      : "Amount off (₹)"
                  }
                  htmlFor="of-val"
                >
                  <input
                    id="of-val"
                    type="number"
                    min={0}
                    max={
                      editing.discount_type === "percentage" ? 100 : undefined
                    }
                    step="1"
                    value={editing.discount_value}
                    onChange={(e) => set("discount_value", e.target.value)}
                    className={inputClass}
                  />
                </Field>
              )}
              {editing.discount_type === "percentage" && (
                <Field label="Maximum discount (₹, optional)" htmlFor="of-max">
                  <input
                    id="of-max"
                    type="number"
                    min={0}
                    step="1"
                    value={editing.max_discount}
                    onChange={(e) => set("max_discount", e.target.value)}
                    className={inputClass}
                  />
                </Field>
              )}
              <Field label="Minimum order (₹)" htmlFor="of-min">
                <input
                  id="of-min"
                  type="number"
                  min={0}
                  step="1"
                  value={editing.min_order_amount}
                  onChange={(e) => set("min_order_amount", e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Starts (India time)" htmlFor="of-start">
                <input
                  id="of-start"
                  type="datetime-local"
                  value={editing.starts_at}
                  onChange={(e) => set("starts_at", e.target.value)}
                  required
                  className={inputClass}
                />
              </Field>
              <Field label="Ends (India time)" htmlFor="of-end">
                <input
                  id="of-end"
                  type="datetime-local"
                  value={editing.ends_at}
                  onChange={(e) => set("ends_at", e.target.value)}
                  required
                  className={inputClass}
                />
              </Field>
              <div className="space-y-3 rounded-xl border border-line p-3 sm:col-span-2">
                <Field
                  label="Repeat"
                  htmlFor="of-repeat"
                  hint="Between the start and end dates above. The coupon only works on these days and times."
                >
                  <select
                    id="of-repeat"
                    value={editing.repeat}
                    onChange={(e) => set("repeat", e.target.value as Repeat)}
                    className={inputClass}
                  >
                    <option value="none">
                      Doesn&apos;t repeat (runs the whole time)
                    </option>
                    <option value="daily">Every day</option>
                    <option value="weekend">
                      Every weekend (Sat &amp; Sun)
                    </option>
                    <option value="weekdays">Every weekday (Mon–Fri)</option>
                    <option value="custom">Choose days…</option>
                  </select>
                </Field>
                {editing.repeat === "custom" && (
                  <div
                    className="flex flex-wrap gap-1.5"
                    role="group"
                    aria-label="Days of the week"
                  >
                    {WEEKDAYS.map((d) => {
                      const on = editing.days.includes(d.iso);
                      return (
                        <button
                          key={d.iso}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            set(
                              "days",
                              on
                                ? editing.days.filter((x) => x !== d.iso)
                                : [...editing.days, d.iso],
                            )
                          }
                          className={cn(
                            "rounded-lg px-3 py-1.5 text-xs font-bold transition",
                            on
                              ? "bg-brand text-on-brand"
                              : "border border-line bg-surface text-ink-muted hover:text-ink",
                          )}
                        >
                          {d.short}
                        </button>
                      );
                    })}
                  </div>
                )}
                {editing.repeat !== "none" && (
                  <>
                    <label className="flex items-center gap-2 text-sm text-ink">
                      <input
                        type="checkbox"
                        checked={editing.timed}
                        onChange={(e) => set("timed", e.target.checked)}
                        className="size-4 accent-(--brand)"
                      />
                      Only at certain times (India time)
                    </label>
                    {editing.timed && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="time"
                          value={editing.daily_from}
                          onChange={(e) => set("daily_from", e.target.value)}
                          aria-label="Daily start time"
                          className={cn(inputClass, "w-auto")}
                        />
                        <span className="text-xs text-ink-subtle">to</span>
                        <input
                          type="time"
                          value={editing.daily_to}
                          onChange={(e) => set("daily_to", e.target.value)}
                          aria-label="Daily end time"
                          className={cn(inputClass, "w-auto")}
                        />
                      </div>
                    )}
                    <p className="text-xs font-semibold text-ink-muted">
                      {describeSchedule({
                        repeatDays:
                          editing.repeat === "custom"
                            ? editing.days
                            : REPEAT_DAYS[editing.repeat],
                        dailyFrom: editing.timed
                          ? editing.daily_from || null
                          : null,
                        dailyTo: editing.timed
                          ? editing.daily_to || null
                          : null,
                      }) ?? "Pick at least one day."}
                    </p>
                  </>
                )}
              </div>
              <Field label="Button text" htmlFor="of-cta">
                <input
                  id="of-cta"
                  value={editing.cta_text}
                  onChange={(e) => set("cta_text", e.target.value)}
                  maxLength={30}
                  className={inputClass}
                />
              </Field>
              <Field
                label="Button link"
                htmlFor="of-href"
                hint="#menu, #location, or a page like /"
              >
                <input
                  id="of-href"
                  value={editing.cta_href}
                  onChange={(e) => set("cta_href", e.target.value)}
                  className={cn(inputClass, "font-mono")}
                />
              </Field>
              <div className="flex items-center justify-between rounded-xl border border-line p-3 sm:col-span-2">
                <span className="text-sm font-medium text-ink">Active</span>
                <Toggle
                  checked={editing.is_active}
                  onChange={(v) => set("is_active", v)}
                  label="Offer active"
                />
              </div>
            </div>
            {formError && (
              <div className="mt-3">
                <Notice tone="error">{formError}</Notice>
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2 border-t border-line pt-4">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl px-4 py-2.5 text-sm font-semibold text-ink-muted hover:bg-surface-2"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover disabled:opacity-60"
              >
                {saving && <Spinner />}{" "}
                {editing.id ? "Save offer" : "Create offer"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

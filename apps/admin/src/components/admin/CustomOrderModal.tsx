"use client";

import { Check, Plus, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { Notice, Spinner, errorText, inputClass } from "@/components/admin/ui";
import { Modal } from "@shared/components/ui/Modal";
import { cn, formatINR } from "@shared/lib/format";
import { apiPost } from "@/lib/api";
import { BILL_TYPES, CUSTOM_GST_RATES, customTotals, isGstin, isSac, quantityLabel, roomGstRate } from "@/lib/admin/billing";
import type { BillType } from "@/lib/admin/types";
import { BackdateField, backdateValue, noBackdate } from "@/components/admin/BackdateField";

/**
 * Custom order (any member from migration 0026; managers and owners before): a bill for anything that isn't on the menu,
 * such as guest-house rooms, events, catering or hire. Free category, free name/value
 * fields, free lines with their own price and GST rate, and an optional first
 * payment. api.create_custom_order_v1 (migration 0023) computes the stored figures
 * with the same rules as the preview here.
 */

const CATEGORIES = ["Guest House", "Event", "Catering", "Banquet hall", "Other"];
const FIELD_SUGGESTIONS: Record<string, string[]> = {
  "Guest House": ["Room", "Check-in", "Check-out", "Guests"],
  Event: ["Event", "Date", "Guests"],
  Catering: ["Event", "Date", "Venue", "Plates"],
  "Banquet hall": ["Event", "Date", "Guests"],
};
/** The bill type a category starts with (staff can change it) */
const CATEGORY_BILL: Record<string, BillType> = { "Guest House": "room", Catering: "restaurant", Event: "other", "Banquet hall": "other", Other: "other" };
const MAX_FIELDS = 20;
const MAX_LINES = 50;
type PayMode = "cash" | "upi" | "card";

interface FieldDraft {
  id: number;
  label: string;
  value: string;
}
interface LineDraft {
  id: number;
  description: string;
  quantity: string;
  unitPrice: string;
  gstRate: number;
  /** SAC / HSN code (starts with the bill type's) */
  sac: string;
  /** Staff picked the rate themselves: don't suggest one any more */
  rateTouched: boolean;
}

const newKey = () => `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

export function CustomOrderModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (ref: string) => void }) {
  return (
    <Modal open={open} onClose={onClose} labelledBy="custom-order-title" size="2xl" flush>
      {open && <CustomOrderForm onClose={onClose} onCreated={onCreated} />}
    </Modal>
  );
}

function CustomOrderForm({ onClose, onCreated }: { onClose: () => void; onCreated: (ref: string) => void }) {
  const { billing, isManager } = useAdmin();
  // Entered later: the time the order was actually taken (managers and owners, database 1.27.0)
  const canBackdate = isManager && !!billing.orderEdits;
  const [backdate, setBackdate] = useState(noBackdate);
  // From database 1.26.0 GST needs the outlet's GSTIN
  // (not known to be missing: when it couldn't be read, the database still checks it)
  const noGstin = !!billing.gstinRequired && !billing.outletGstin && !billing.gstinUnknown;
  const nextId = useRef(3);
  const idemKey = useRef(newKey());
  const [category, setCategory] = useState("Guest House");
  const [billType, setBillType] = useState<BillType>("room");
  const [asBusiness, setAsBusiness] = useState(false);
  const [buyer, setBuyer] = useState({ name: "", gstin: "", address: "" });
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [fields, setFields] = useState<FieldDraft[]>([]);
  const [lines, setLines] = useState<LineDraft[]>([{ id: 1, description: "", quantity: "1", unitPrice: "", gstRate: BILL_TYPES.room.rate, sac: BILL_TYPES.room.sac, rateTouched: false }]);
  const [notes, setNotes] = useState("");
  const [details, setDetails] = useState("");
  const qtyLabel = quantityLabel(category, billType);
  const [status, setStatus] = useState<"confirmed" | "completed">("confirmed");
  const [payMode, setPayMode] = useState<PayMode>("cash");
  const [received, setReceived] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = lines.map((l) => ({ description: l.description.trim(), quantity: Math.floor(Number(l.quantity)), unitPrice: Number(l.unitPrice), gstRate: l.gstRate }));
  const totals = customTotals(parsed, billing.gstInclusive);
  const receivedNum = Number(received) || 0;
  const suggestions = (FIELD_SUGGESTIONS[category.trim()] ?? []).filter((s) => !fields.some((f) => f.label.trim().toLowerCase() === s.toLowerCase()));

  const addField = (label = "") => setFields((list) => (list.length >= MAX_FIELDS ? list : [...list, { id: nextId.current++, label, value: "" }]));
  const updateField = (id: number, patch: Partial<FieldDraft>) => setFields((list) => list.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const addLine = () =>
    setLines((list) =>
      list.length >= MAX_LINES
        ? list
        : [...list, { id: nextId.current++, description: "", quantity: "1", unitPrice: "", gstRate: BILL_TYPES[billType].rate, sac: BILL_TYPES[billType].sac, rateTouched: false }]
    );
  const updateLine = (id: number, patch: Partial<LineDraft>) =>
    setLines((list) =>
      list.map((l) => {
        if (l.id !== id) return l;
        const next = { ...l, ...patch };
        // Rooms: suggest the rate from the price per day until staff pick one
        if (billType === "room" && !next.rateTouched && patch.unitPrice !== undefined && Number(patch.unitPrice) > 0) next.gstRate = roomGstRate(Number(patch.unitPrice));
        return next;
      })
    );
  const changeBillType = (t: BillType) => {
    const prev = BILL_TYPES[billType];
    setBillType(t);
    setLines((list) =>
      list.map((l) => ({
        ...l,
        sac: l.sac === prev.sac ? BILL_TYPES[t].sac : l.sac,
        gstRate: l.rateTouched ? l.gstRate : t === "room" && Number(l.unitPrice) > 0 ? roomGstRate(Number(l.unitPrice)) : BILL_TYPES[t].rate,
      }))
    );
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = phone.replace(/\D/g, "");
    if (category.trim().length < 2) return setError("Say what this order is for, for example Guest House.");
    if (digits && !/^[6-9]\d{9}$/.test(digits.slice(-10))) return setError("Enter a valid 10-digit mobile number, or leave it empty.");
    const usedFields = fields.filter((f) => f.label.trim() || f.value.trim());
    if (usedFields.some((f) => !f.label.trim() || !f.value.trim())) return setError("Each field needs a name and a value, or remove it.");
    if (parsed.some((l) => !l.description)) return setError("Describe every line, or remove the empty ones.");
    if (parsed.some((l) => !(l.quantity >= 1 && l.quantity <= 9999))) return setError(qtyLabel === "Nights" ? "Nights must be whole numbers from 1 to 9,999." : "Quantities must be whole numbers from 1 to 9,999.");
    if (lines.some((l) => !/^\d{1,7}(\.\d{1,2})?$/.test(l.unitPrice.trim()) || Number(l.unitPrice) > 1_000_000))
      return setError("Enter a price for every line (₹0 to ₹10,00,000, at most 2 decimals).");
    if (receivedNum < 0 || receivedNum > totals.total) return setError(`The amount received can be at most ${formatINR(totals.total)}.`);
    if (noGstin && parsed.some((l) => l.gstRate > 0)) return setError("GST can't be charged without the outlet's GSTIN. Set each line's GST to 0%, or ask the owner to add the GSTIN in Payments & GST.");
    if (billing.gstDocs && lines.some((l) => l.sac.trim() && !isSac(l.sac))) return setError("A SAC / HSN code has 4 to 8 digits, or leave it empty.");
    const sendBuyer = billing.gstDocs && asBusiness && (buyer.name.trim() || buyer.gstin.trim() || buyer.address.trim());
    if (sendBuyer && buyer.gstin.trim() && !isGstin(buyer.gstin)) return setError("That GSTIN doesn't look right. It has 15 characters, like 19ABCDE1234F1Z5.");
    if (sendBuyer && buyer.name.trim().length < 2) return setError("Enter the business name for the bill.");
    const when = backdateValue(canBackdate ? backdate : { ...backdate, on: false });
    if (!when.ok) return setError(when.error);

    setSaving(true);
    try {
      const res = await apiPost<{ order_ref: string }>("orders/custom", {
        idempotency_key: idemKey.current,
        category: category.trim(),
        customer: { name: name.trim(), phone: digits },
        fields: usedFields.map((f) => ({ label: f.label.trim(), value: f.value.trim() })),
        lines: parsed.map((l, i) => {
          const sac = lines[i].sac.replace(/\s/g, "");
          return { description: l.description, quantity: l.quantity, unit_price: Math.round(l.unitPrice * 100) / 100, gst_rate: l.gstRate, ...(billing.gstDocs && sac ? { sac } : {}) };
        }),
        ...(billing.gstDocs ? { bill_type: billType } : {}),
        ...(sendBuyer ? { buyer: { name: buyer.name.trim(), gstin: buyer.gstin.trim().toUpperCase(), address: buyer.address.trim() } } : {}),
        notes: notes.trim(),
        ...(details.trim() ? { details: details.trim() } : {}),
        status,
        payment_mode: payMode,
        amount_paid: Math.round(receivedNum * 100) / 100,
        ...(when.iso ? { ordered_at: when.iso } : {}),
      });
      onCreated(res.order_ref);
      onClose();
    } catch (err) {
      const msg = errorText(err);
      setError(/create_custom_order_v1|could not find the function/i.test(msg) ? "Custom orders need a database update (migration 0023). Ask the owner to run it." : msg);
      idemKey.current = newKey();
    } finally {
      setSaving(false);
    }
  };

  const seg = (on: boolean) =>
    cn("flex items-center justify-center rounded-lg px-2.5 py-2 text-xs font-bold transition", on ? "bg-brand text-on-brand shadow-card" : "text-ink-muted hover:text-ink");
  const label = "mb-1 block text-xs font-semibold text-ink-muted";
  const lineGrid = billing.gstDocs ? "sm:grid-cols-[minmax(0,5fr)_4.5rem_7rem_5.5rem_5.5rem_2.25rem]" : "sm:grid-cols-[minmax(0,5fr)_4.5rem_7rem_5.5rem_2.25rem]";

  return (
    <form onSubmit={submit} className="flex max-h-[92dvh] min-h-0 w-full min-w-0 flex-col">
      <header className="border-b border-line px-4 py-3.5 pr-14 sm:px-5">
        <h2 id="custom-order-title" className="font-display text-lg font-bold text-ink">
          Custom order
        </h2>
        <p className="text-xs text-ink-subtle">For anything that isn&apos;t on the menu: rooms, events, catering, hire. You set every line and price.</p>
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
        {/* What and who */}
        <section className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="co-category" className={label}>
              Order for
            </label>
            <input
              id="co-category"
              list="co-categories"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                const t = CATEGORY_BILL[e.target.value];
                if (t && billing.gstDocs) changeBillType(t);
              }}
              maxLength={40}
              className={inputClass}
              required
            />
            <datalist id="co-categories">
              {CATEGORIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <div>
            <label htmlFor="co-name" className={label}>
              Customer name
            </label>
            <input id="co-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Optional" className={inputClass} />
          </div>
          <div>
            <label htmlFor="co-phone" className={label}>
              Mobile (optional)
            </label>
            <input id="co-phone" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={14} className={inputClass} />
          </div>
        </section>

        {billing.gstDocs && (
          <section className="space-y-3">
            <div>
              <span className={label}>Bill type (sets the service code and GST rate of new lines)</span>
              <div className="inline-flex flex-wrap rounded-xl border border-line bg-surface-2 p-1" role="radiogroup" aria-label="Bill type">
                {(Object.keys(BILL_TYPES) as BillType[]).map((t) => (
                  <button key={t} type="button" role="radio" aria-checked={billType === t} onClick={() => changeBillType(t)} className={seg(billType === t)}>
                    {BILL_TYPES[t].label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="flex items-center gap-2 text-sm font-semibold text-ink">
                <input type="checkbox" checked={asBusiness} onChange={(e) => setAsBusiness(e.target.checked)} className="size-4 accent-(--brand)" />
                Bill to a business (GSTIN)
              </label>
              {asBusiness && (
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <input value={buyer.name} onChange={(e) => setBuyer({ ...buyer, name: e.target.value })} maxLength={100} placeholder="Business name" aria-label="Business name" className={inputClass} />
                  <input
                    value={buyer.gstin}
                    onChange={(e) => setBuyer({ ...buyer, gstin: e.target.value.toUpperCase() })}
                    maxLength={15}
                    placeholder="GSTIN (optional)"
                    aria-label="Business GSTIN"
                    className={cn(inputClass, "font-mono")}
                  />
                  <input value={buyer.address} onChange={(e) => setBuyer({ ...buyer, address: e.target.value })} maxLength={200} placeholder="Address (optional)" aria-label="Business address" className={inputClass} />
                </div>
              )}
            </div>
          </section>
        )}

        {/* Free fields */}
        <section>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-ink">Details</h3>
            <span className="text-xs text-ink-subtle">Any name and value, printed on the bill</span>
          </div>
          {fields.length > 0 && (
            <ul className="mb-2 space-y-2">
              {fields.map((f) => (
                <li key={f.id} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] gap-2">
                  <input value={f.label} onChange={(e) => updateField(f.id, { label: e.target.value })} maxLength={40} placeholder="Name, e.g. Room" aria-label="Field name" className={inputClass} />
                  <input value={f.value} onChange={(e) => updateField(f.id, { value: e.target.value })} maxLength={200} placeholder="Value, e.g. 102" aria-label={`Value for ${f.label || "field"}`} className={inputClass} />
                  <button type="button" onClick={() => setFields((list) => list.filter((x) => x.id !== f.id))} aria-label={`Remove ${f.label || "field"}`} className="rounded-lg p-2 text-ink-muted hover:bg-danger-soft hover:text-danger-ink">
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((s) => (
              <button key={s} type="button" onClick={() => addField(s)} className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink-muted hover:text-ink">
                + {s}
              </button>
            ))}
            {fields.length < MAX_FIELDS && (
              <button type="button" onClick={() => addField()} className="flex items-center gap-1 rounded-lg border border-dashed border-line-strong px-2.5 py-1.5 text-xs font-semibold text-ink">
                <Plus className="size-3.5" aria-hidden /> Add field
              </button>
            )}
          </div>
        </section>

        {/* Lines */}
        <section>
          <h3 className="mb-2 text-sm font-bold text-ink">Lines</h3>
          {noGstin && (
            <p className="mb-2 rounded-xl border border-line bg-surface-2 p-2.5 text-xs text-ink-muted">
              GST can&apos;t be charged yet: the owner adds the outlet&apos;s GSTIN in Payments &amp; GST. Until then, set each line&apos;s GST to 0%.
            </p>
          )}
          <div className={cn("hidden gap-2 px-0.5 pb-1 text-[11px] font-semibold text-ink-subtle sm:grid", lineGrid)}>
            <span>Description</span>
            <span>{qtyLabel}</span>
            <span>Price (₹)</span>
            <span>GST</span>
            {billing.gstDocs && <span>SAC</span>}
            <span />
          </div>
          <ul className="space-y-2">
            {lines.map((l, i) => (
              <li key={l.id} className={cn("grid grid-cols-[minmax(0,1fr)_4.5rem_7rem] gap-2", lineGrid)}>
                <input
                  value={l.description}
                  onChange={(e) => updateLine(l.id, { description: e.target.value })}
                  maxLength={120}
                  placeholder={i === 0 ? "e.g. Deluxe room, per night" : "Description"}
                  aria-label={`Line ${i + 1} description`}
                  className={cn(inputClass, "col-span-3 sm:col-span-1")}
                />
                <input value={l.quantity} onChange={(e) => updateLine(l.id, { quantity: e.target.value })} inputMode="numeric" aria-label={`Line ${i + 1} ${qtyLabel === "Nights" ? "nights" : "quantity"}`} className={inputClass} />
                <input value={l.unitPrice} onChange={(e) => updateLine(l.id, { unitPrice: e.target.value })} inputMode="decimal" placeholder="0" aria-label={`Line ${i + 1} price per unit`} className={inputClass} />
                <select value={l.gstRate} onChange={(e) => updateLine(l.id, { gstRate: Number(e.target.value), rateTouched: true })} aria-label={`Line ${i + 1} GST rate`} className={inputClass}>
                  {CUSTOM_GST_RATES.map((r) => (
                    <option key={r} value={r}>
                      {r}%
                    </option>
                  ))}
                </select>
                {billing.gstDocs && (
                  <input
                    value={l.sac}
                    onChange={(e) => updateLine(l.id, { sac: e.target.value.replace(/[^0-9]/g, "").slice(0, 8) })}
                    inputMode="numeric"
                    placeholder="SAC"
                    aria-label={`Line ${i + 1} SAC / HSN code`}
                    className={cn(inputClass, "font-mono")}
                  />
                )}
                <button
                  type="button"
                  disabled={lines.length === 1}
                  onClick={() => setLines((list) => list.filter((x) => x.id !== l.id))}
                  aria-label={`Remove line ${i + 1}`}
                  className="rounded-lg p-2 text-ink-muted hover:bg-danger-soft hover:text-danger-ink disabled:opacity-30"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          {lines.length < MAX_LINES && (
            <button type="button" onClick={addLine} className="mt-2 flex items-center gap-1 rounded-lg border border-dashed border-line-strong px-2.5 py-1.5 text-xs font-semibold text-ink">
              <Plus className="size-3.5" aria-hidden /> Add line
            </button>
          )}
          <p className="mt-2 text-[11px] text-ink-subtle">
            {billing.gstInclusive ? "Prices include GST: the tax is worked out of each price." : "GST is added on top of each price."} {billType === "room" && billing.gstDocs
              ? "Room lines suggest 5% up to ₹7,500 per night and 18% above; change it if your accountant says otherwise."
              : "Check the right rate with your accountant (for example, rooms and restaurant food can have different rates)."}
          </p>
        </section>

        <section>
          <label htmlFor="co-details" className={label}>
            Additional details (printed on the bill)
          </label>
          <textarea
            id="co-details"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={1000}
            rows={3}
            placeholder="e.g. Check-in after 2 pm. Breakfast included. Extra mattress for one guest."
            className={inputClass}
          />
          <p className="mt-1 text-[11px] text-ink-subtle">Printed as written, line breaks included ({details.length}/1000).</p>
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="co-notes" className={label}>
              Notes (not printed)
            </label>
            <textarea id="co-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={3} className={inputClass} />
          </div>
          <div className="space-y-3">
            <div>
              <span className={label}>Status</span>
              <div className="inline-flex rounded-xl border border-line bg-surface-2 p-1" role="radiogroup" aria-label="Status">
                {(
                  [
                    ["confirmed", "Open"],
                    ["completed", "Completed"],
                  ] as const
                ).map(([v, t]) => (
                  <button key={v} type="button" role="radio" aria-checked={status === v} onClick={() => setStatus(v)} className={seg(status === v)}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="co-received" className={label}>
                  Received now (₹)
                </label>
                <input id="co-received" value={received} onChange={(e) => setReceived(e.target.value)} inputMode="decimal" placeholder="0" className={inputClass} />
                <button type="button" onClick={() => setReceived(String(totals.total))} className="mt-1 text-[11px] font-semibold text-brand-text hover:underline">
                  Full amount
                </button>
              </div>
              {receivedNum > 0 && (
              <div>
                <label htmlFor="co-mode" className={label}>
                  Paid by
                </label>
                <select id="co-mode" value={payMode} onChange={(e) => setPayMode(e.target.value as PayMode)} className={inputClass}>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                </select>
              </div>
              )}
            </div>
            {canBackdate && (
              <BackdateField value={backdate} onChange={setBackdate} note={receivedNum > 0 ? "The payment is recorded with the time you enter it." : undefined} />
            )}
          </div>
        </section>
      </div>

      <footer className="space-y-2 border-t border-line bg-surface p-3 sm:px-5">
        <dl className="space-y-0.5 text-xs">
          {totals.tax > 0 && (
            <div className="flex justify-between text-ink-muted">
              <dt>Taxable value</dt>
              <dd className="tabular-nums">{formatINR(totals.taxable)}</dd>
            </div>
          )}
          {totals.rates
            .filter((r) => r.rate > 0)
            .map((r) => (
              <div key={r.rate} className="flex justify-between text-ink-muted">
                <dt>
                  CGST {r.rate / 2}% + SGST {r.rate / 2}%{billing.gstInclusive ? " (incl.)" : ""}
                </dt>
                <dd className="tabular-nums">{formatINR(r.tax)}</dd>
              </div>
            ))}
          <div className="flex justify-between pt-1 text-base font-extrabold text-ink">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatINR(totals.total)}</dd>
          </div>
          {receivedNum > 0 && receivedNum < totals.total && (
            <div className="flex justify-between font-semibold text-warning-ink">
              <dt>Due after this payment</dt>
              <dd className="tabular-nums">{formatINR(Math.round((totals.total - receivedNum) * 100) / 100)}</dd>
            </div>
          )}
        </dl>
        {error && <Notice tone="error">{error}</Notice>}
        <button
          type="submit"
          disabled={saving}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-on-brand shadow-card transition hover:bg-brand-hover disabled:opacity-50"
        >
          {saving ? <Spinner className="size-4" /> : <Check className="size-4" aria-hidden />}
          Create custom order · {formatINR(totals.total)}
        </button>
      </footer>
    </form>
  );
}

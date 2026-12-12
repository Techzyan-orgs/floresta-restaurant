"use client";

import { Check, Plus, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { Notice, Spinner, errorText, inputClass } from "@/components/admin/ui";
import { Modal } from "@shared/components/ui/Modal";
import { cn, formatINR } from "@shared/lib/format";
import { apiPost } from "@/lib/api";
import { CUSTOM_GST_RATES, customTotals } from "@/lib/admin/billing";

/**
 * Custom order (managers and owners): a bill for anything that isn't on the menu,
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
  const { billing } = useAdmin();
  const nextId = useRef(3);
  const idemKey = useRef(newKey());
  const [category, setCategory] = useState("Guest House");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [fields, setFields] = useState<FieldDraft[]>([]);
  const [lines, setLines] = useState<LineDraft[]>([{ id: 1, description: "", quantity: "1", unitPrice: "", gstRate: 5 }]);
  const [notes, setNotes] = useState("");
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
  const addLine = () => setLines((list) => (list.length >= MAX_LINES ? list : [...list, { id: nextId.current++, description: "", quantity: "1", unitPrice: "", gstRate: list.at(-1)?.gstRate ?? 5 }]));
  const updateLine = (id: number, patch: Partial<LineDraft>) => setLines((list) => list.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = phone.replace(/\D/g, "");
    if (category.trim().length < 2) return setError("Say what this order is for, for example Guest House.");
    if (digits && !/^[6-9]\d{9}$/.test(digits.slice(-10))) return setError("Enter a valid 10-digit mobile number, or leave it empty.");
    const usedFields = fields.filter((f) => f.label.trim() || f.value.trim());
    if (usedFields.some((f) => !f.label.trim() || !f.value.trim())) return setError("Each field needs a name and a value, or remove it.");
    if (parsed.some((l) => !l.description)) return setError("Describe every line, or remove the empty ones.");
    if (parsed.some((l) => !(l.quantity >= 1 && l.quantity <= 9999))) return setError("Quantities must be whole numbers from 1 to 9,999.");
    if (lines.some((l) => !/^\d{1,7}(\.\d{1,2})?$/.test(l.unitPrice.trim()) || Number(l.unitPrice) > 1_000_000))
      return setError("Enter a price for every line (₹0 to ₹10,00,000, at most 2 decimals).");
    if (receivedNum < 0 || receivedNum > totals.total) return setError(`The amount received can be at most ${formatINR(totals.total)}.`);

    setSaving(true);
    try {
      const res = await apiPost<{ order_ref: string }>("orders/custom", {
        idempotency_key: idemKey.current,
        category: category.trim(),
        customer: { name: name.trim(), phone: digits },
        fields: usedFields.map((f) => ({ label: f.label.trim(), value: f.value.trim() })),
        lines: parsed.map((l) => ({ description: l.description, quantity: l.quantity, unit_price: Math.round(l.unitPrice * 100) / 100, gst_rate: l.gstRate })),
        notes: notes.trim(),
        status,
        payment_mode: payMode,
        amount_paid: Math.round(receivedNum * 100) / 100,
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
            <input id="co-category" list="co-categories" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={40} className={inputClass} required />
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
          <div className="hidden grid-cols-[minmax(0,5fr)_4.5rem_7rem_5.5rem_2.25rem] gap-2 px-0.5 pb-1 text-[11px] font-semibold text-ink-subtle sm:grid">
            <span>Description</span>
            <span>Qty</span>
            <span>Price (₹)</span>
            <span>GST</span>
            <span />
          </div>
          <ul className="space-y-2">
            {lines.map((l, i) => (
              <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_4.5rem_7rem] gap-2 sm:grid-cols-[minmax(0,5fr)_4.5rem_7rem_5.5rem_2.25rem]">
                <input
                  value={l.description}
                  onChange={(e) => updateLine(l.id, { description: e.target.value })}
                  maxLength={120}
                  placeholder={i === 0 ? "e.g. Deluxe room, per night" : "Description"}
                  aria-label={`Line ${i + 1} description`}
                  className={cn(inputClass, "col-span-3 sm:col-span-1")}
                />
                <input value={l.quantity} onChange={(e) => updateLine(l.id, { quantity: e.target.value })} inputMode="numeric" aria-label={`Line ${i + 1} quantity`} className={inputClass} />
                <input value={l.unitPrice} onChange={(e) => updateLine(l.id, { unitPrice: e.target.value })} inputMode="decimal" placeholder="0" aria-label={`Line ${i + 1} price per unit`} className={inputClass} />
                <select value={l.gstRate} onChange={(e) => updateLine(l.id, { gstRate: Number(e.target.value) })} aria-label={`Line ${i + 1} GST rate`} className={inputClass}>
                  {CUSTOM_GST_RATES.map((r) => (
                    <option key={r} value={r}>
                      {r}%
                    </option>
                  ))}
                </select>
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
            {billing.gstInclusive ? "Prices include GST: the tax is worked out of each price." : "GST is added on top of each price."} Check the right rate with your accountant (for example, rooms
            and restaurant food can have different rates).
          </p>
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

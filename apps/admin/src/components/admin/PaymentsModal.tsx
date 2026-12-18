"use client";

import { Check, Undo2 } from "lucide-react";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { OrderHoldNotice, useOrderHold } from "@/components/admin/OrderHold";
import { Loading, Notice, Spinner, errorText, inputClass, useLoader } from "@/components/admin/ui";
import { Modal } from "@shared/components/ui/Modal";
import { cn, formatINR } from "@shared/lib/format";
import { apiGet, apiPost } from "@/lib/api";
import { fmtDateTime, paymentProgress, type OrderRow } from "@/lib/admin/types";
import { useT } from "@/lib/i18n/I18nProvider";
import { customerLabel, paymentModeLabel } from "@/lib/i18n/labels";

/**
 * Payments of one order (migration 0023): what has been received, what is due, every
 * amount with who took it, and a form to record the next one. Staff record; managers
 * void a wrong entry (kept with the reason). Never more than the amount due.
 */

interface PaymentRow {
  id: string;
  amount: number;
  method: OrderRow["payment_mode"];
  note: string | null;
  recorded_by_name: string | null;
  voided_at: string | null;
  void_reason: string | null;
  created_at: string;
}

const newKey = () => `pay_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

export function PaymentsModal({ order, onClose, onChanged }: { order: OrderRow | null; onClose: () => void; onChanged: () => void }) {
  return (
    <Modal open={!!order} onClose={onClose} labelledBy="payments-title" size="lg">
      {order && <Payments key={order.id} order={order} onChanged={onChanged} />}
    </Modal>
  );
}

function Payments({ order, onChanged }: { order: OrderRow; onChanged: () => void }) {
  const { isManager } = useAdmin();
  const t = useT();
  const [rows, setRows] = useState<PaymentRow[] | null>(null);
  const [paidNow, setPaidNow] = useState(() => paymentProgress(order).paid);
  const total = paymentProgress(order).total;
  const due = Math.max(0, Math.round((total - paidNow) * 100) / 100);
  const [amount, setAmount] = useState(() => String(due));
  const [method, setMethod] = useState<"cash" | "upi" | "card" | "online">(order.payment_mode);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idemKey = useRef(newKey());
  const legacyPaid = order.payment_status === "paid" && order.attributes?.amount_paid == null;
  const closed = order.status === "cancelled" || order.payment_status === "refunded";
  const hold = useOrderHold(order, "payment", onChanged);

  const load = useCallback(async () => {
    try {
      const r = await apiGet<{ payments: PaymentRow[] }>("orders/payments", { orderId: order.id });
      setRows(r.payments);
    } catch (err) {
      setError(errorText(err));
      setRows([]);
    }
  }, [order.id]);
  useLoader(load);

  const record = async (e: FormEvent) => {
    e.preventDefault();
    const n = Number(amount);
    if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()) || !(n > 0)) return setError(t("orders.enterAmount"));
    if (n > due) return setError(t("orders.onlyDue", { amount: formatINR(due) }));
    setBusy(true);
    setError(null);
    try {
      const r = await apiPost<{ amount_paid: number; amount_due: number }>("orders/payments", {
        orderId: order.id,
        amount: n,
        method,
        note: note.trim(),
        idempotency_key: idemKey.current,
      });
      idemKey.current = newKey();
      setPaidNow(Number(r.amount_paid));
      setAmount(String(Number(r.amount_due)));
      setNote("");
      await load();
      onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const voidPayment = async (p: PaymentRow) => {
    const reason = window.prompt(t("pay.voidPrompt", { amount: formatINR(Number(p.amount)) }));
    if (!reason || reason.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      const r = await apiPost<{ amount_paid: number }>("orders/payments/void", { paymentId: p.id, reason: reason.trim() });
      setPaidNow(Number(r.amount_paid));
      setAmount(String(Math.max(0, Math.round((total - Number(r.amount_paid)) * 100) / 100)));
      await load();
      onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 id="payments-title" className="font-display text-lg font-semibold text-ink">
          {t("pay.title", { ref: order.order_ref })}
        </h2>
        <p className="text-sm text-ink-muted">{customerLabel(t, order)}</p>
      </div>
      <OrderHoldNotice hold={hold} />

      <dl className="grid grid-cols-3 gap-2 text-center">
        {(
          [
            ["pay.total", total, "text-ink"],
            ["pay.received", legacyPaid ? total : paidNow, "text-success-ink"],
            ["pay.due", legacyPaid ? 0 : due, due > 0 && !legacyPaid ? "text-warning-ink" : "text-ink-muted"],
          ] as const
        ).map(([k, v, tone]) => (
          <div key={k} className="rounded-xl bg-surface-2 px-2 py-2.5">
            <dt className="text-[11px] font-semibold text-ink-subtle">{t(k)}</dt>
            <dd className={cn("text-base font-extrabold tabular-nums", tone)}>{formatINR(v)}</dd>
          </div>
        ))}
      </dl>

      {!rows ? (
        <Loading label={t("pay.loading")} />
      ) : rows.length === 0 ? (
        <p className="text-sm text-ink-subtle">{legacyPaid ? t("pay.legacyPaid") : t("pay.none")}</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line text-sm">
          {rows.map((p) => (
            <li key={p.id} className={cn("flex items-start justify-between gap-3 px-3 py-2", p.voided_at && "opacity-60")}>
              <div className="min-w-0">
                <p className={cn("font-semibold tabular-nums text-ink", p.voided_at && "line-through")}>
                  {formatINR(Number(p.amount))} <span className="font-normal text-ink-muted">· {paymentModeLabel(t, p.method)}</span>
                </p>
                <p className="text-xs text-ink-subtle">
                  {fmtDateTime(p.created_at)}
                  {p.recorded_by_name ? ` · ${p.recorded_by_name}` : ""}
                  {p.note ? ` · ${p.note}` : ""}
                </p>
                {p.voided_at && <p className="text-xs text-danger-ink">{t("pay.voided", { reason: p.void_reason ?? "" })}</p>}
              </div>
              {isManager && !p.voided_at && (
                <button
                  type="button"
                  disabled={busy || !hold.ready}
                  onClick={() => void voidPayment(p)}
                  className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-ink-muted hover:bg-surface-2 hover:text-ink disabled:opacity-50"
                >
                  <Undo2 className="size-3.5" aria-hidden /> {t("pay.void")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!closed && !legacyPaid && due > 0 && (
        <form onSubmit={record} className="space-y-2 rounded-xl border border-line p-3">
          <p className="text-sm font-bold text-ink">{t("pay.recordTitle")}</p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="pay-amount" className="mb-1 block text-xs font-semibold text-ink-muted">
                {t("pay.amount")}
              </label>
              <input id="pay-amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className={inputClass} />
            </div>
            <div>
              <label htmlFor="pay-method" className="mb-1 block text-xs font-semibold text-ink-muted">
                {t("no.paidBy")}
              </label>
              <select id="pay-method" value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className={inputClass}>
                <option value="cash">{t("payMode.cash")}</option>
                <option value="upi">{t("payMode.upi")}</option>
                <option value="card">{t("payMode.card")}</option>
                <option value="online">{t("payMode.online")}</option>
              </select>
            </div>
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder={t("pay.notePlaceholder")} aria-label={t("pay.noteLabel")} className={inputClass} />
          <button
            type="submit"
            disabled={busy || !hold.ready}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card transition hover:bg-brand-hover disabled:opacity-50"
          >
            {busy ? <Spinner className="size-4" /> : <Check className="size-4" aria-hidden />}
            {Number(amount) > 0 ? t("pay.record", { amount: formatINR(Number(amount)) }) : t("pay.recordPayment")}
          </button>
        </form>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

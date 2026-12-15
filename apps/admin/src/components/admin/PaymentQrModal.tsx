"use client";

import { Check, Copy, QrCode } from "lucide-react";
import { useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { Notice } from "@/components/admin/ui";
import { Modal } from "@shared/components/ui/Modal";
import { UpiQr } from "@shared/components/ui/UpiQr";
import { site } from "@shared/config/site";
import { formatINR } from "@shared/lib/format";
import { upiPayLink } from "@shared/lib/upi";
import { paymentProgress, type OrderRow } from "@/lib/admin/types";

/** An order that can still be paid: not cancelled, not refunded, something due */
export function canShowPaymentQr(o: OrderRow): boolean {
  return o.status !== "cancelled" && o.payment_status === "unpaid" && paymentProgress(o).due > 0;
}

/**
 * "Payment QR": a UPI QR for the amount still due on the order, to show the customer
 * at the counter or table. Drawn in the browser (no outside QR service). Scanning it
 * opens any UPI app with the outlet's UPI ID, the amount and the order number filled
 * in. The payment is not recorded by itself: check it arrived, then press Mark paid.
 */
export function PaymentQrModal({ order, onClose, onMarkPaid }: { order: OrderRow | null; onClose: () => void; onMarkPaid: (o: OrderRow) => void }) {
  return (
    <Modal open={!!order} onClose={onClose} labelledBy="payment-qr-title">
      {order && <PaymentQr order={order} onClose={onClose} onMarkPaid={onMarkPaid} />}
    </Modal>
  );
}

function PaymentQr({ order, onClose, onMarkPaid }: { order: OrderRow; onClose: () => void; onMarkPaid: (o: OrderRow) => void }) {
  const { branchSettings } = useAdmin();
  const [copied, setCopied] = useState(false);
  const vpa = branchSettings.upi_vpa?.trim() || null;
  const { due, partial } = paymentProgress(order);
  const link = vpa ? upiPayLink({ vpa, payee: site.name, amount: due, note: `Order ${order.order_ref}` }) : null;

  return (
    <div className="space-y-4">
      <header className="pr-10">
        <h2 id="payment-qr-title" className="flex items-center gap-2 font-display text-lg font-bold text-ink">
          <QrCode className="size-5" aria-hidden /> Pay for order {order.order_ref}
        </h2>
        <p className="text-xs text-ink-muted">Show this to the customer. Any UPI app (GPay, PhonePe, Paytm, BHIM…) can scan it.</p>
      </header>

      {!link ? (
        <Notice tone="info">No UPI ID is saved for this outlet yet. The owner adds it in Payments &amp; GST.</Notice>
      ) : (
        <>
          <div className="flex flex-col items-center gap-2">
            <UpiQr link={link} label={`UPI QR code to pay ${formatINR(due)} for order ${order.order_ref}`} size={240} />
            <p className="text-2xl font-extrabold tabular-nums text-ink">{formatINR(due)}</p>
            <p className="text-xs text-ink-muted">{partial ? "Still due on this order" : "Order total"}</p>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(vpa!);
                  setCopied(true);
                } catch {
                  /* copying isn't allowed here: the ID is shown anyway */
                }
              }}
              className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1 text-xs font-semibold text-ink-muted hover:text-ink"
            >
              <Copy className="size-3.5" aria-hidden /> UPI ID: <span className="font-mono">{vpa}</span> {copied ? "· copied" : ""}
            </button>
          </div>
          <p className="rounded-xl bg-surface-2 p-2.5 text-xs text-ink-muted">
            The payment isn&apos;t recorded by itself. Check it has arrived in your UPI app, then press <strong>Mark paid</strong>.
          </p>
        </>
      )}

      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        {link && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onMarkPaid(order);
            }}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover"
          >
            <Check className="size-4" aria-hidden /> Payment received · Mark paid
          </button>
        )}
        <button type="button" onClick={onClose} className="rounded-xl border border-line-strong px-4 py-2.5 text-sm font-bold text-ink hover:bg-surface-2">
          Close
        </button>
      </div>
    </div>
  );
}

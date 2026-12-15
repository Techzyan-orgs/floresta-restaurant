"use client";

import {
  Bike,
  ChefHat,
  ClipboardList,
  FileText,
  Wallet,
  Printer,
  Clock,
  Download,
  IndianRupee,
  LayoutGrid,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  StickyNote,
  Store,
  Table2,
  Ticket,
  UtensilsCrossed,
  X,
  ReceiptText,
  CalendarCheck2,
  History,
  Pencil,
  QrCode,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import {
  EmptyState,
  Loading,
  Notice,
  PageHeader,
  Spinner,
  errorText,
  inputClass,
  useLoader,
} from "@/components/admin/ui";
import {
  PAYMENT_MODE_LABEL,
  customerLabel,
  orderTypeLabel,
  paymentProgress,
  STATUS_ACTION,
  STATUS_LABEL,
  STATUS_TONE,
  fmtDateTime,
  isBackdated,
  fmtTime,
  istDateKey,
  num,
  timeAgo,
  type OrderRow,
} from "@/lib/admin/types";
import { cn, formatINR } from "@shared/lib/format";
import { apiGet, apiPost } from "@/lib/api";
import { DietMark } from "@shared/components/ui/DietMark";
import { downloadCsv, toCsv } from "@/lib/admin/csv";
import { WhatsAppIcon } from "@shared/components/ui/WhatsAppIcon";
import { NewOrderModal, canEditOrder } from "@/components/admin/NewOrderModal";
import { CustomOrderModal } from "@/components/admin/CustomOrderModal";
import { PaymentsModal } from "@/components/admin/PaymentsModal";
import { PaymentQrModal, canShowPaymentQr } from "@/components/admin/PaymentQrModal";
import { CreditNotesModal, GenerateBillModal, Gstr1Modal } from "@/components/admin/GstDocsModals";
import { OrderHoldNotice, useOrderHold } from "@/components/admin/OrderHold";
import type { OrderHold } from "@/app/api/admin/orders/holds/route";
import { ApiError } from "@/lib/api";
import { Modal } from "@shared/components/ui/Modal";
import { printBill, printKot } from "@/lib/admin/bill";
import { DailyCloseModal } from "@/components/admin/DailyCloseModal";
import { DateRangePicker } from "@/components/admin/DateRangePicker";
import {
  addDaysKey,
  rangeBounds,
  type CustomRange,
  type RangePreset,
} from "@/lib/admin/dateRange";

/** A fresh key per "Mark paid" press (the button is disabled while it runs) */
const newPayKey = () => `pay_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

/** Counter orders taken without a number store this placeholder */
const NO_PHONE = "0000000000";

type Tab = "active" | "completed" | "cancelled" | "all";

const TABS: { id: Tab; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
  { id: "all", label: "All" },
];

const RANGES: RangePreset[] = [
  "today",
  "yesterday",
  "7d",
  "1m",
  "3m",
  "6m",
  "1y",
  "all",
  "custom",
];

const TYPE_ICON = {
  delivery: Bike,
  takeaway: ShoppingBag,
  "dine-in": UtensilsCrossed,
  custom: ClipboardList,
} as const;

type View = "cards" | "table";
const VIEW_KEY = "floresta_admin_orders_view";

const PAYMENT_STATUS_LABEL: Record<OrderRow["payment_status"], string> = {
  unpaid: "Unpaid",
  paid: "Paid",
  refunded: "Refunded",
};
const PAYMENT_STATUS_TONE: Record<OrderRow["payment_status"], string> = {
  unpaid: "bg-warning-soft text-warning-ink",
  paid: "bg-success-soft text-success-ink",
  refunded: "bg-info-soft text-info-ink",
};

const itemsSummary = (o: OrderRow) =>
  (o.order_items ?? [])
    .map(
      (it) =>
        `${it.quantity}× ${it.item_name}${it.variant_label ? ` (${it.variant_label})` : ""}`,
    )
    .join(", ");

/** Live orders console (Spicy Garden /admin/orders): realtime list, status workflow, payments. */
export default function OrdersPage() {
  const { workflow, orderVersion, isManager, refreshCounts, billing } = useAdmin();
  const [truncated, setTruncated] = useState(false);
  const [tab, setTab] = useState<Tab>("active");
  const [range, setRange] = useState<RangePreset>("today");
  const [custom, setCustom] = useState<CustomRange>(() => {
    const today = istDateKey(new Date());
    return { from: addDaysKey(today, -6), to: today };
  });
  const bounds = rangeBounds(range, custom);
  const rangeError = typeof bounds === "string" ? bounds : null;
  const fromIso =
    typeof bounds === "string" ? null : (bounds.from?.toISOString() ?? null);
  const toIso =
    typeof bounds === "string" ? null : (bounds.to?.toISOString() ?? null);
  const [query, setQuery] = useState("");
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  // "Edit order" (database 1.27.0): the counter order being changed
  const [editFor, setEditFor] = useState<OrderRow | null>(null);
  // "Payment QR": UPI QR for what is still due on the order
  const [qrFor, setQrFor] = useState<OrderRow | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [paymentsFor, setPaymentsFor] = useState<OrderRow | null>(null);
  const [billFor, setBillFor] = useState<OrderRow | null>(null);
  const [creditFor, setCreditFor] = useState<OrderRow | null>(null);
  const [gstr1Open, setGstr1Open] = useState(false);
  const [dayCloseOpen, setDayCloseOpen] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const [issued, setIssued] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // Cards (kitchen view) or a compact table (counter / review view), remembered per device
  const [view, setViewState] = useState<View>(() =>
    typeof window !== "undefined" && localStorage.getItem(VIEW_KEY) === "table"
      ? "table"
      : "cards",
  );
  const setView = (v: View) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // storage unavailable
    }
  };

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Orders someone else is working on right now (migration 0027), refreshed every 20 s
  const [holds, setHolds] = useState<Record<string, OrderHold>>({});
  const loadHolds = useCallback(async () => {
    try {
      const r = await apiGet<{ holds: OrderHold[] }>("orders/holds");
      setHolds(Object.fromEntries(r.holds.map((h) => [h.order_id, h])));
    } catch {
      /* the badge is a hint; the database still refuses clashing changes */
    }
  }, []);
  useEffect(() => {
    if (!billing.holds) return;
    const id = setInterval(() => void loadHolds(), 20_000);
    return () => clearInterval(id);
  }, [billing.holds, loadHolds]);
  const holdLabel = (o: OrderRow) => {
    const h = holds[o.id];
    if (!h || new Date(h.expires_at).getTime() < now) return null;
    const what = h.purpose === "payment" ? "payment" : h.purpose === "bill" ? "bill" : h.purpose === "credit_note" ? "credit note" : "update";
    return `${h.held_by_name ?? "Someone"} · ${what}`;
  };
  // A change refused because someone else holds or changed the order: show the latest
  const refreshIfClash = (err: unknown) => {
    if (err instanceof ApiError && (err.code === "ORDER_CHANGED" || err.code === "ORDER_IN_USE")) void load();
  };

  const load = useCallback(async () => {
    if (tab !== "active" && rangeError) return;
    try {
      // Unfinished orders always need handling, however old they are, so "Active" has no date range.
      // Every matching order (up to 5,000) is read page by page on the server.
      const res = await apiGet<{ orders: OrderRow[]; truncated: boolean }>(
        "orders",
        tab === "active" ? { tab } : { tab, from: fromIso, to: toIso });
      setError(null);
      setTruncated(res.truncated);
      setOrders(res.orders);
    } catch (err) {
      setError(errorText(err));
    }
    if (billing.holds) void loadHolds();
  }, [tab, rangeError, fromIso, toIso, billing.holds, loadHolds]);

  useLoader(load, orderVersion);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!orders || !q) return orders;
    return orders.filter(
      (o) =>
        o.order_ref.toLowerCase().includes(q) ||
        (o.attributes?.invoice_no ?? "").toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.customer_phone.includes(q),
    );
  }, [orders, query]);

  const nextStatuses = (o: OrderRow) =>
    (workflow.transitions[o.status] ?? []).filter(
      (st) =>
        st !== "cancelled" &&
        !(st === "out_for_delivery" && o.order_type !== "delivery"),
    );
  const canCancelOrder = (o: OrderRow) =>
    (workflow.transitions[o.status] ?? []).includes("cancelled") &&
    (isManager || ["pending", "confirmed"].includes(o.status));

  const canGenerateBill = (o: OrderRow) =>
    billing.invoiceOnDemand && !o.attributes?.invoice_no && o.status !== "cancelled";

  const exportCsv = () => {
    if (!isManager) return;
    const csv = toCsv(
      [
        "Order",
        "Placed (IST)",
        "Customer",
        "Phone",
        "Type",
        "Address",
        "Items",
        "Notes",
        "Subtotal",
        "Discount",
        "Tax",
        "Total",
        "Coupon",
        "Payment",
        "Payment status",
        "Status",
        "Source",
        "Order entered by",
        "Discount reason",
        "GST invoice No.",
        "Received",
        "Due",
        "Details",
      ],
      (visible ?? []).map((o) => [
        o.order_ref,
        fmtDateTime(o.created_at),
        o.customer_name,
        o.customer_phone,
        orderTypeLabel(o),
        o.delivery_address,
        itemsSummary(o),
        o.notes,
        num(o.subtotal),
        num(o.discount_amount),
        num(o.tax_amount),
        num(o.total),
        o.coupon_code,
        PAYMENT_MODE_LABEL[o.payment_mode],
        PAYMENT_STATUS_LABEL[o.payment_status],
        STATUS_LABEL[o.status] ?? o.status,
        o.source === "pos" ? "Counter" : "Website",
        o.attributes?.created_by_name ?? "",
        o.attributes?.discount_reason ?? "",
        o.attributes?.invoice_no ?? "",
        paymentProgress(o).paid,
        o.status === "cancelled" ? 0 : paymentProgress(o).due,
        (o.attributes?.custom?.fields ?? []).map((f) => `${f.label}: ${f.value}`).join("; "),
      ]),
    );
    downloadCsv(
      `floresta-orders-${tab}-${tab === "active" ? "open" : range === "custom" ? `${custom.from}_to_${custom.to}` : range}-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
    );
  };

  // "Complete" on an unpaid order asks first: mark it paid, or complete it as unpaid on purpose
  const [unpaidCheck, setUnpaidCheck] = useState<OrderRow | null>(null);

  // Kitchen ticket: items and notes only (menu orders; custom bills have nothing to cook)
  function kot(order: OrderRow) {
    if (!printKot(order)) setError("Your browser blocked the kitchen ticket window. Allow pop-ups for this site, then try again.");
  }
  const showKot = (o: OrderRow) => o.status !== "cancelled" && o.order_type !== "custom" && (o.order_items?.length ?? 0) > 0;

  function print(order: OrderRow) {
    if (!printBill(order, billing.supplierGstin))
      setError(
        "Your browser blocked the bill window. Allow pop-ups for this site, then try again.",
      );
  }

  async function setStatus(
    order: OrderRow,
    status: string,
    opts: { confirmedUnpaid?: boolean } = {},
  ) {
    if (
      status === "cancelled" &&
      !window.confirm(
        `Cancel order ${order.order_ref}? The customer should be informed.`,
      )
    )
      return;
    if (
      status === "completed" &&
      order.payment_status === "unpaid" &&
      !opts.confirmedUnpaid
    ) {
      setUnpaidCheck(order);
      return;
    }
    setBusyId(order.id);
    setError(null);
    try {
      await apiPost("orders/status", { orderId: order.id, status, version: order.version });
      void refreshCounts();
      // The version moved: no check until the list reloads
      setOrders(
        (list) =>
          list?.map((o) =>
            o.id === order.id
              ? { ...o, status, status_updated_at: new Date().toISOString(), version: undefined }
              : o,
          ) ?? null,
      );
      if (billing.holds) void load();
    } catch (err) {
      setError(errorText(err));
      refreshIfClash(err);
    } finally {
      setBusyId(null);
    }
  }

  // Issues the tax-invoice number (bills on demand, migration 0023)
  async function generateBill(order: OrderRow) {
    // With migration 0025 the bill can go to a business (GSTIN): ask first
    if (billing.gstDocs) return setBillFor(order);
    setBusyId(order.id);
    setError(null);
    try {
      const r = await apiPost<{ invoice_no: string }>("orders/invoice", { orderId: order.id });
      setIssued(`Tax invoice ${r.invoice_no} issued for order ${order.order_ref}. Print the bill to hand it over.`);
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyId(null);
    }
  }

  // With part payments (migration 0023), "paid" is recorded as the amount still due, so the
  // payment record always adds up; before it, only the status changes.
  async function markPaid(order: OrderRow, method: OrderRow["payment_mode"], amount: number) {
    const { due } = paymentProgress(order);
    if (billing.ready && due > 0) {
      await apiPost("orders/payments", {
        orderId: order.id,
        amount: Math.min(amount, due),
        method,
        note: "",
        idempotency_key: newPayKey(),
      });
    } else {
      await apiPost("orders/payment", { orderId: order.id, paymentStatus: "paid" });
    }
  }

  // "Mark paid" asks how much was paid and how (part payments allowed), records it,
  // and completes the order if asked. The order turns paid once the full amount is in.
  const [payPrompt, setPayPrompt] = useState<{ order: OrderRow; complete: boolean } | null>(null);
  const [payMode, setPayMode] = useState<OrderRow["payment_mode"]>("cash");
  const [payAmount, setPayAmount] = useState("");
  const [payError, setPayError] = useState<string | null>(null);
  const payHold = useOrderHold(payPrompt?.order ?? null, "payment", () => void load());
  const askPaid = (order: OrderRow, complete = false) => {
    setPayMode(order.payment_mode);
    setPayAmount(String(paymentProgress(order).due || num(order.total)));
    setPayError(null);
    setPayPrompt({ order, complete });
  };

  async function confirmPaid() {
    if (!payPrompt) return;
    const { order, complete } = payPrompt;
    const due = paymentProgress(order).due;
    const amount = Number(payAmount);
    if (billing.ready) {
      if (!/^\d+(\.\d{1,2})?$/.test(payAmount.trim()) || !(amount > 0))
        return setPayError("Enter the amount received.");
      if (amount > due) return setPayError(`Only ${formatINR(due)} is due.`);
    }
    const full = !billing.ready || amount >= due;
    const method = payMode;
    setPayPrompt(null);
    setBusyId(order.id);
    setError(null);
    try {
      await markPaid(order, method, amount);
      setOrders(
        (list) =>
          list?.map((o) =>
            o.id !== order.id
              ? o
              : full
                ? { ...o, payment_status: "paid", payment_mode: method }
                : { ...o, attributes: { ...o.attributes, amount_paid: paymentProgress(o).paid + amount } },
          ) ?? null,
      );
    } catch (err) {
      setError(errorText(err));
      refreshIfClash(err);
      setBusyId(null);
      return;
    }
    setBusyId(null);
    // The payment moved the version: complete without the check
    if (complete) await setStatus({ ...order, payment_status: full ? "paid" : order.payment_status, payment_mode: method, version: undefined }, "completed", { confirmedUnpaid: true });
    else void load();
  }

  async function setPayment(
    order: OrderRow,
    payment: OrderRow["payment_status"],
  ) {
    if (
      payment === "refunded" &&
      !window.confirm(`Mark order ${order.order_ref} as refunded?`)
    )
      return;
    if (payment === "paid") return askPaid(order);
    setBusyId(order.id);
    setError(null);
    try {
      await apiPost("orders/payment", { orderId: order.id, paymentStatus: payment, version: order.version });
      setOrders(
        (list) =>
          list?.map((o) =>
            o.id === order.id ? { ...o, payment_status: payment, version: undefined } : o,
          ) ?? null,
      );
      if (billing.holds) void load();
    } catch (err) {
      setError(errorText(err));
      refreshIfClash(err);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Orders"
        description="New orders appear here instantly. Accept them quickly: customers see their order as placed."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void load()}
              className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-muted hover:text-ink"
            >
              <RefreshCw className="size-3.5" aria-hidden /> Refresh
            </button>
            {isManager && (
              <button
                type="button"
                onClick={() => setDayCloseOpen(true)}
                className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-muted hover:text-ink"
              >
                <CalendarCheck2 className="size-3.5" aria-hidden /> Day close
              </button>
            )}
            {isManager && billing.gstDocs && (
              <button
                type="button"
                onClick={() => setGstr1Open(true)}
                className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-muted hover:text-ink"
              >
                <FileText className="size-3.5" aria-hidden /> GST summary
              </button>
            )}
            {billing.ready && (isManager || billing.customForStaff) && (
              <button
                type="button"
                onClick={() => {
                  setCreated(null);
                  setCustomOpen(true);
                }}
                className="flex items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3.5 py-2 text-xs font-bold text-ink transition hover:bg-surface-2"
              >
                <ClipboardList className="size-4" aria-hidden /> Custom order
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setCreated(null);
                setNewOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-bold text-on-brand shadow-card transition hover:bg-brand-hover"
            >
              <Plus className="size-4" aria-hidden /> New order
            </button>
          </div>
        }
      />

      <NewOrderModal
        open={newOpen || !!editFor}
        edit={editFor}
        onClose={() => {
          setNewOpen(false);
          setEditFor(null);
        }}
        onCreated={(ref, edited) => {
          if (edited) setIssued(`Order ${ref} updated. Print the bill again if you had printed it.`);
          else setCreated(ref);
          void load();
        }}
      />

      <PaymentQrModal order={qrFor} onClose={() => setQrFor(null)} onMarkPaid={(o) => void setPayment(o, "paid")} />

      <CustomOrderModal
        open={customOpen}
        onClose={() => setCustomOpen(false)}
        onCreated={(ref) => {
          setCreated(ref);
          void load();
        }}
      />
      <GenerateBillModal
        order={billFor}
        onClose={() => setBillFor(null)}
        onIssued={(no, o) => {
          setIssued(`Invoice ${no} issued for order ${o.order_ref}. Print the bill to hand it over.`);
          void load();
        }}
      />
      <CreditNotesModal order={creditFor} onClose={() => setCreditFor(null)} onChanged={() => void load()} />
      <Gstr1Modal open={gstr1Open} onClose={() => setGstr1Open(false)} />
      <DailyCloseModal open={dayCloseOpen} onClose={() => setDayCloseOpen(false)} />
      <PaymentsModal
        order={paymentsFor}
        onClose={() => setPaymentsFor(null)}
        onChanged={() => void load()}
      />

      <Modal
        open={!!unpaidCheck}
        onClose={() => setUnpaidCheck(null)}
        labelledBy="unpaid-check-title"
        size="lg"
      >
        {unpaidCheck && (
          <div className="space-y-4">
            <div>
              <h2
                id="unpaid-check-title"
                className="font-display text-lg font-semibold text-ink"
              >
                Order {unpaidCheck.order_ref} is still unpaid
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                {customerLabel(unpaidCheck)} ·{" "}
                {paymentProgress(unpaidCheck).partial
                  ? `${formatINR(paymentProgress(unpaidCheck).due)} of ${formatINR(num(unpaidCheck.total))} still due`
                  : formatINR(num(unpaidCheck.total))}{" "}
                · {PAYMENT_MODE_LABEL[unpaidCheck.payment_mode]}. Has the customer
                paid?
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              <button
                type="button"
                onClick={() => {
                  const o = unpaidCheck;
                  setUnpaidCheck(null);
                  askPaid(o, true);
                }}
                className="rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card transition hover:bg-brand-hover"
              >
                Paid: mark paid &amp; complete
              </button>
              <button
                type="button"
                onClick={() => {
                  const o = unpaidCheck;
                  setUnpaidCheck(null);
                  void setStatus(o, "completed", { confirmedUnpaid: true });
                }}
                className="rounded-xl border border-danger/40 px-4 py-2.5 text-sm font-bold text-danger-ink transition hover:bg-danger-soft"
              >
                Not paid: complete as unpaid
              </button>
              <button
                type="button"
                onClick={() => setUnpaidCheck(null)}
                className="rounded-xl px-4 py-2.5 text-sm font-semibold text-ink-muted transition hover:bg-surface-2 sm:mr-auto"
              >
                Go back
              </button>
            </div>
          </div>
        )}
      </Modal>
      <Modal
        open={!!payPrompt}
        onClose={() => setPayPrompt(null)}
        labelledBy="pay-mode-title"
        size="lg"
      >
        {payPrompt && (
          <div className="space-y-4">
            <div>
              <h2
                id="pay-mode-title"
                className="font-display text-lg font-semibold text-ink"
              >
                Payment for {payPrompt.order.order_ref}
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                {customerLabel(payPrompt.order)} · Total{" "}
                {formatINR(num(payPrompt.order.total))}
                {paymentProgress(payPrompt.order).paid > 0 &&
                  ` · ${formatINR(paymentProgress(payPrompt.order).paid)} already received`}
                {" "}· <strong>{formatINR(paymentProgress(payPrompt.order).due)} due</strong>
              </p>
            </div>
            <OrderHoldNotice hold={payHold} />
            {billing.ready && (
              <div>
                <label htmlFor="pay-prompt-amount" className="mb-1 block text-xs font-semibold text-ink-muted">
                  How much was paid? (₹)
                </label>
                <input
                  id="pay-prompt-amount"
                  value={payAmount}
                  onChange={(e) => {
                    setPayAmount(e.target.value);
                    setPayError(null);
                  }}
                  inputMode="decimal"
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-ink-subtle">
                  {Number(payAmount) > 0 && Number(payAmount) < paymentProgress(payPrompt.order).due
                    ? `Part payment: ${formatINR(Math.round((paymentProgress(payPrompt.order).due - Number(payAmount)) * 100) / 100)} will still be due.`
                    : "The full amount due. Enter less for a part payment."}
                </p>
              </div>
            )}
            <p className="text-xs font-semibold text-ink-muted">Paid by</p>
            <div
              className="grid grid-cols-2 gap-2 sm:grid-cols-4"
              role="radiogroup"
              aria-label="Mode of payment"
            >
              {(["cash", "upi", "card", "online"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={payMode === m}
                  onClick={() => setPayMode(m)}
                  className={cn(
                    "rounded-xl px-3 py-2.5 text-sm font-bold transition",
                    payMode === m
                      ? "bg-brand text-on-brand shadow-card"
                      : "border border-line bg-surface text-ink-muted hover:text-ink",
                  )}
                >
                  {PAYMENT_MODE_LABEL[m]}
                </button>
              ))}
            </div>
            {payError && <Notice tone="error">{payError}</Notice>}
            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              <button
                type="button"
                onClick={() => void confirmPaid()}
                disabled={!payHold.ready}
                className="rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card transition hover:bg-brand-hover"
              >
                {billing.ready && Number(payAmount) > 0
                  ? `Record ${formatINR(Number(payAmount))}`
                  : "Mark paid"}
                {payPrompt.complete ? " & complete" : ""} · {PAYMENT_MODE_LABEL[payMode]}
              </button>
              <button
                type="button"
                onClick={() => setPayPrompt(null)}
                className="rounded-xl px-4 py-2.5 text-sm font-semibold text-ink-muted transition hover:bg-surface-2 sm:mr-auto"
              >
                Go back
              </button>
            </div>
          </div>
        )}
      </Modal>
      {created && (
        <div className="mb-4">
          <Notice tone="success" onClose={() => setCreated(null)}>
            Order {created} created. It is in the list below.
          </Notice>
        </div>
      )}
      {issued && (
        <div className="mb-4">
          <Notice tone="success" onClose={() => setIssued(null)}>
            {issued}
          </Notice>
        </div>
      )}

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Order status"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "rounded-xl px-3.5 py-2 text-xs font-bold transition",
                tab === t.id
                  ? "bg-brand text-on-brand shadow-card"
                  : "border border-line bg-surface text-ink-muted hover:text-ink",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab !== "active" && (
            <DateRangePicker
              presets={RANGES}
              value={range}
              onChange={setRange}
              custom={custom}
              onCustomChange={setCustom}
            />
          )}
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle"
              aria-hidden
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Order no., name or phone"
              aria-label="Search orders"
              className={cn(inputClass, "w-60 pl-9")}
            />
          </div>
          <div
            className="inline-flex rounded-xl border border-line bg-surface-2 p-1"
            role="radiogroup"
            aria-label="Layout"
          >
            {(
              [
                ["cards", "Cards", LayoutGrid],
                ["table", "Table", Table2],
              ] as const
            ).map(([v, label, Icon]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={view === v}
                onClick={() => setView(v)}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition",
                  view === v
                    ? "bg-surface text-ink shadow-card"
                    : "text-ink-muted hover:text-ink",
                )}
              >
                <Icon className="size-3.5" aria-hidden /> {label}
              </button>
            ))}
          </div>
          {isManager && view === "table" && visible && visible.length > 0 && (
            <button
              type="button"
              onClick={exportCsv}
              className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-muted hover:text-ink"
            >
              <Download className="size-3.5" aria-hidden /> Export CSV
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4">
          <Notice tone="error" onClose={() => setError(null)}>
            {error}
          </Notice>
        </div>
      )}
      {truncated && (
        <div className="mb-4">
          <Notice tone="info">
            Showing the newest 5,000 orders. Pick a shorter date range or a
            status to see older ones.
          </Notice>
        </div>
      )}
      {!isManager && tab !== "active" && (
        <div className="mb-4">
          <Notice tone="info">
            Staff see this outlet&apos;s orders from the last 48 hours and every
            unfinished order. Ask a manager for older orders.
          </Notice>
        </div>
      )}

      {tab !== "active" && rangeError ? (
        <Notice tone="info">{rangeError}</Notice>
      ) : !visible ? (
        <Loading label="Loading orders…" />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<ChefHat className="size-6" aria-hidden />}
          title={tab === "active" ? "No active orders" : "No orders here"}
        >
          {tab === "active"
            ? "Keep this page open. New orders appear with a chime (turn Sound Alerts on)."
            : "Try another tab or date range."}
        </EmptyState>
      ) : view === "table" ? (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
          <table className="w-full min-w-[1080px] text-left text-sm">
            <thead className="bg-surface-2 text-xs font-semibold text-ink-muted">
              <tr>
                <th scope="col" className="px-3 py-2.5">
                  Order
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Placed
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Customer
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Type
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Items
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  Total
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Payment
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Status
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((o) => {
                const TypeIcon = TYPE_ICON[o.order_type];
                const next = nextStatuses(o);
                const busy = busyId === o.id;
                const summary = itemsSummary(o);
                return (
                  <tr
                    key={o.id}
                    className={cn(
                      "align-top",
                      o.status === "pending"
                        ? "bg-danger-soft/40"
                        : "hover:bg-surface-2/60",
                    )}
                  >
                    <td className="px-3 py-2.5">
                      <span className="font-semibold text-ink">
                        {o.order_ref}
                      </span>
                      {holdLabel(o) && (
                        <span className="mt-0.5 block text-[11px] font-bold text-warning-ink" title="Someone is working on this order">
                          In use · {holdLabel(o)}
                        </span>
                      )}
                      {o.attributes?.invoice_no && (
                        <span
                          className="mt-0.5 block text-[11px] font-semibold text-ink-muted"
                          title="GST tax-invoice number"
                        >
                          {o.attributes.invoice_no}
                        </span>
                      )}
                      {o.source === "pos" && (
                        <span className="mt-0.5 block text-[11px] text-ink-subtle">
                          Counter
                          {o.attributes?.created_by_name
                            ? ` · entered by ${o.attributes.created_by_name}`
                            : ""}
                        </span>
                      )}
                    </td>
                    <td
                      className="whitespace-nowrap px-3 py-2.5 text-xs text-ink-muted"
                      title={fmtDateTime(o.created_at)}
                    >
                      {fmtTime(o.created_at)}
                      <span className="block text-ink-subtle">
                        {timeAgo(o.created_at, now)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="block font-medium text-ink">
                        {customerLabel(o)}
                      </span>
                      {o.customer_phone !== NO_PHONE ? (
                        <a
                          href={`tel:+91${o.customer_phone.replace(/\D/g, "")}`}
                          className="text-xs text-brand-text hover:underline"
                        >
                          {o.customer_phone}
                        </a>
                      ) : (
                        <span className="text-xs text-ink-subtle">
                          No phone
                        </span>
                      )}
                    </td>
                    <td
                      className="whitespace-nowrap px-3 py-2.5 text-xs text-ink"
                      title={o.delivery_address ?? undefined}
                    >
                      <span className="flex items-center gap-1.5">
                        <TypeIcon
                          className="size-3.5 text-ink-muted"
                          aria-hidden
                        />{" "}
                        {orderTypeLabel(o)}
                        {o.attributes?.table && (
                          <span className="font-semibold">
                            · {o.attributes.table}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="max-w-xs px-3 py-2.5 text-xs text-ink">
                      <span className="line-clamp-2" title={summary}>
                        {summary}
                      </span>
                      {o.notes && (
                        <span
                          className="mt-1 flex items-start gap-1 text-warning-ink"
                          title={o.notes}
                        >
                          <StickyNote
                            className="mt-0.5 size-3 shrink-0"
                            aria-hidden
                          />
                          <span className="line-clamp-1">{o.notes}</span>
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums text-ink">
                      {formatINR(num(o.total))}
                      {num(o.discount_amount) > 0 && (
                        <span className="block text-[11px] font-normal text-ink-subtle">
                          −{formatINR(num(o.discount_amount))}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs">
                      <span className="text-ink-muted">
                        {PAYMENT_MODE_LABEL[o.payment_mode]}
                      </span>{" "}
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-bold",
                          PAYMENT_STATUS_TONE[o.payment_status],
                        )}
                      >
                        {paymentProgress(o).partial
                          ? "Part paid"
                          : PAYMENT_STATUS_LABEL[o.payment_status]}
                      </span>
                      {paymentProgress(o).partial && o.status !== "cancelled" && (
                        <span className="mt-1 block font-semibold tabular-nums text-warning-ink">
                          {formatINR(paymentProgress(o).due)} due
                        </span>
                      )}
                      {o.payment_status === "unpaid" &&
                        o.status !== "cancelled" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void setPayment(o, "paid")}
                            className="mt-1 block font-semibold text-success-ink hover:underline disabled:opacity-50"
                          >
                            {paymentProgress(o).partial ? "Mark rest paid" : "Mark paid"}
                          </button>
                        )}
                      {canShowPaymentQr(o) && (
                        <button
                          type="button"
                          onClick={() => setQrFor(o)}
                          className="mt-1 flex items-center gap-1 font-semibold text-brand-text hover:underline"
                        >
                          <QrCode className="size-3" aria-hidden /> Payment QR
                        </button>
                      )}
                      {billing.ready && (
                        <button
                          type="button"
                          onClick={() => setPaymentsFor(o)}
                          className="mt-1 block font-semibold text-brand-text hover:underline"
                        >
                          Payments
                        </button>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                          STATUS_TONE[o.status] ??
                            "bg-surface-2 text-ink-muted",
                        )}
                      >
                        {STATUS_LABEL[o.status] ?? o.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {next[0] && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void setStatus(o, next[0])}
                            className="flex items-center gap-1 whitespace-nowrap rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-on-brand shadow-sm transition hover:bg-brand-hover disabled:opacity-60"
                          >
                            {busy && <Spinner />}
                            {STATUS_ACTION[next[0]] ??
                              STATUS_LABEL[next[0]] ??
                              next[0]}
                          </button>
                        )}
                        {billing.orderEdits && canEditOrder(o) && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setCreated(null);
                              setEditFor(o);
                            }}
                            title="Edit order"
                            aria-label={`Edit order ${o.order_ref}`}
                            className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-2 hover:text-ink disabled:opacity-60"
                          >
                            <Pencil className="size-4" aria-hidden />
                          </button>
                        )}
                        {canGenerateBill(o) && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void generateBill(o)}
                            title="Generate bill (issues the tax-invoice number)"
                            aria-label={`Generate bill for ${o.order_ref}`}
                            className="rounded-lg p-1.5 text-brand-text transition hover:bg-surface-2 disabled:opacity-60"
                          >
                            <FileText className="size-4" aria-hidden />
                          </button>
                        )}
                        {showKot(o) && (
                          <button
                            type="button"
                            onClick={() => kot(o)}
                            title="Print kitchen ticket"
                            aria-label={`Print kitchen ticket for ${o.order_ref}`}
                            className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-2 hover:text-ink"
                          >
                            <ChefHat className="size-4" aria-hidden />
                          </button>
                        )}
                        {o.status !== "cancelled" && (
                          <button
                            type="button"
                            disabled={canGenerateBill(o)}
                            onClick={() => print(o)}
                            title={canGenerateBill(o) ? "Generate the bill first" : "Print bill"}
                            aria-label={`Print bill for ${o.order_ref}`}
                            className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                          >
                            <Printer className="size-4" aria-hidden />
                          </button>
                        )}
                        {isManager && billing.gstDocs && o.attributes?.invoice_no && (
                          <button
                            type="button"
                            onClick={() => setCreditFor(o)}
                            title="Credit notes"
                            aria-label={`Credit notes for ${o.order_ref}`}
                            className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-2 hover:text-ink"
                          >
                            <ReceiptText className="size-4" aria-hidden />
                          </button>
                        )}
                        {canCancelOrder(o) && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void setStatus(o, "cancelled")}
                            title="Cancel order"
                            aria-label={`Cancel order ${o.order_ref}`}
                            className="rounded-lg p-1.5 text-danger-ink transition hover:bg-danger-soft disabled:opacity-60"
                          >
                            <X className="size-4" aria-hidden />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {visible.map((o) => {
            const TypeIcon = TYPE_ICON[o.order_type];
            const next = nextStatuses(o);
            const canCancel = canCancelOrder(o);
            const busy = busyId === o.id;
            const phoneDigits = o.customer_phone.replace(/\D/g, "");
            return (
              <article
                key={o.id}
                className={cn(
                  "flex flex-col rounded-2xl border bg-surface p-4 shadow-card transition",
                  o.status === "pending"
                    ? "border-danger/50 ring-2 ring-danger/15"
                    : "border-line",
                )}
              >
                <header className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-lg font-semibold text-ink">
                        {o.order_ref}
                      </h2>
                      {holdLabel(o) && (
                        <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-bold text-warning-ink" title="Someone is working on this order">
                          In use · {holdLabel(o)}
                        </span>
                      )}
                      {o.attributes?.invoice_no && (
                        <span
                          className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-muted"
                          title="GST tax-invoice number"
                        >
                          {o.attributes.invoice_no}
                        </span>
                      )}
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                          STATUS_TONE[o.status] ??
                            "bg-surface-2 text-ink-muted",
                        )}
                      >
                        {STATUS_LABEL[o.status] ?? o.status}
                      </span>
                    </div>
                    <p
                      className="mt-0.5 flex items-center gap-1 text-xs text-ink-subtle"
                      title={fmtDateTime(o.created_at)}
                    >
                      <Clock className="size-3" aria-hidden />{" "}
                      {fmtTime(o.created_at)} · {timeAgo(o.created_at, now)}
                    </p>
                    {isBackdated(o) && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-warning-ink" title="Entered later for the time it was taken">
                        <History className="size-3" aria-hidden /> Taken {fmtDateTime(o.created_at)} · entered {fmtDateTime(o.recorded_at!)}
                      </p>
                    )}
                    {o.attributes?.edited_at && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-subtle" title={fmtDateTime(o.attributes.edited_at)}>
                        <Pencil className="size-3" aria-hidden /> Edited
                        {o.attributes.edited_by_name ? ` by ${o.attributes.edited_by_name}` : ""} · {timeAgo(o.attributes.edited_at, now)}
                      </p>
                    )}
                    {o.source === "pos" && (
                      <p className="mt-0.5 text-xs text-ink-subtle">
                        Counter order
                        {o.attributes?.created_by_name ? (
                          <>
                            {" "}
                            · entered by{" "}
                            <span className="font-semibold text-ink-muted">
                              {o.attributes.created_by_name}
                            </span>
                          </>
                        ) : (
                          ""
                        )}
                      </p>
                    )}
                  </div>
                  <span className="flex items-center gap-1.5 rounded-xl bg-surface-2 px-2.5 py-1 text-xs font-bold text-ink">
                    <TypeIcon className="size-3.5" aria-hidden />{" "}
                    {orderTypeLabel(o)}
                    {o.attributes?.table && <span>· {o.attributes.table}</span>}
                  </span>
                </header>

                <div className="mt-3 rounded-xl bg-surface-2/70 p-3 text-sm">
                  <p className={cn("font-semibold", o.customer_name.trim() ? "text-ink" : "italic text-ink-subtle")}>{customerLabel(o)}</p>
                  {o.customer_phone === NO_PHONE ? (
                    <p className="mt-1 text-xs text-ink-subtle">
                      No phone number
                    </p>
                  ) : (
                    <div className="mt-1 flex flex-wrap gap-3 text-xs">
                      <a
                        href={`tel:+91${phoneDigits}`}
                        className="flex items-center gap-1 font-semibold text-brand-text hover:underline"
                      >
                        <Phone className="size-3.5" aria-hidden />{" "}
                        {o.customer_phone}
                      </a>
                      <a
                        href={`https://wa.me/91${phoneDigits}?text=${encodeURIComponent(`Hi${o.customer_name.trim() ? ` ${o.customer_name.trim()}` : ""}, this is about your order ${o.order_ref}.`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 font-semibold text-success-ink hover:underline"
                      >
                        <WhatsAppIcon className="size-3.5" /> WhatsApp
                      </a>
                    </div>
                  )}
                  {(o.attributes?.custom?.fields?.length ?? 0) > 0 && (
                    <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
                      {o.attributes!.custom!.fields.map((f, i) => (
                        <div key={i} className="contents">
                          <dt className="text-ink-subtle">{f.label}</dt>
                          <dd className="font-semibold text-ink">{f.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {o.attributes?.custom?.details?.trim() && (
                    <p className="mt-2 whitespace-pre-wrap break-words text-xs text-ink-muted">{o.attributes.custom.details.trim()}</p>
                  )}
                  {o.delivery_address && (
                    <p className="mt-2 flex items-start gap-1.5 text-xs text-ink-muted">
                      <MapPin
                        className="mt-0.5 size-3.5 shrink-0"
                        aria-hidden
                      />{" "}
                      {o.delivery_address}
                    </p>
                  )}
                  {o.notes && (
                    <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-warning-soft px-2 py-1.5 text-xs text-warning-ink">
                      <StickyNote
                        className="mt-0.5 size-3.5 shrink-0"
                        aria-hidden
                      />{" "}
                      {o.notes}
                    </p>
                  )}
                </div>

                <ul className="mt-3 divide-y divide-line text-sm">
                  {o.order_items?.map((it) => (
                    <li
                      key={it.id}
                      className="flex items-center justify-between gap-2 py-1.5"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {it.diet && <DietMark diet={it.diet} size="sm" />}
                        <span className="truncate text-ink">
                          <strong className="tabular-nums">
                            {it.quantity}×
                          </strong>{" "}
                          {it.item_name}
                          {it.variant_label && (
                            <span className="text-ink-muted">
                              {" "}
                              ({it.variant_label})
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums text-ink-muted">
                        {formatINR(num(it.line_total))}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-2 space-y-0.5 border-t border-line pt-2 text-xs text-ink-muted">
                  {num(o.discount_amount) > 0 && (
                    <p className="flex justify-between">
                      <span className="flex items-center gap-1">
                        <Ticket className="size-3" aria-hidden /> Discount{" "}
                        {o.coupon_code && `(${o.coupon_code})`}
                      </span>
                      <span className="tabular-nums">
                        −{formatINR(num(o.discount_amount))}
                      </span>
                    </p>
                  )}
                  {o.attributes?.extra_charges?.map((c, i) => (
                    <p key={i} className="flex justify-between">
                      <span>{c.label}</span>
                      <span className="tabular-nums">
                        {formatINR(num(c.amount))}
                      </span>
                    </p>
                  ))}
                  {o.attributes?.gst ? (
                    <>
                      <p className="flex justify-between">
                        <span>
                          {o.attributes.gst.cgst_rate != null
                            ? `CGST ${o.attributes.gst.cgst_rate}% + SGST ${o.attributes.gst.sgst_rate}%`
                            : "CGST + SGST"}
                          {o.attributes.gst.inclusive ? " (included)" : ""}
                        </span>
                        <span className="tabular-nums">
                          {formatINR(
                            num(o.attributes.gst.cgst) + num(o.attributes.gst.sgst),
                          )}
                        </span>
                      </p>
                    </>
                  ) : (
                    num(o.tax_amount) > 0 && (
                      <p className="flex justify-between">
                        <span>Tax</span>
                        <span className="tabular-nums">
                          {formatINR(num(o.tax_amount))}
                        </span>
                      </p>
                    )
                  )}
                  <p className="flex justify-between text-base font-extrabold text-ink">
                    <span>Total</span>
                    <span className="tabular-nums">
                      {formatINR(num(o.total))}
                    </span>
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="flex items-center gap-1 rounded-lg bg-surface-2 px-2 py-1 font-semibold text-ink">
                    <IndianRupee className="size-3" aria-hidden />{" "}
                    {PAYMENT_MODE_LABEL[o.payment_mode]}
                  </span>
                  <span
                    className={cn(
                      "rounded-lg px-2 py-1 font-bold",
                      o.payment_status === "paid"
                        ? "bg-success-soft text-success-ink"
                        : o.payment_status === "refunded"
                          ? "bg-info-soft text-info-ink"
                          : "bg-warning-soft text-warning-ink",
                    )}
                  >
                    {o.payment_status === "paid"
                      ? "Paid"
                      : o.payment_status === "refunded"
                        ? "Refunded"
                        : paymentProgress(o).partial
                          ? `Part paid · ${formatINR(paymentProgress(o).due)} due`
                          : "Unpaid"}
                  </span>
                  {billing.ready && (
                    <button
                      type="button"
                      onClick={() => setPaymentsFor(o)}
                      className="flex items-center gap-1 rounded-lg border border-line px-2 py-1 font-semibold text-ink hover:bg-surface-2"
                    >
                      <Wallet className="size-3" aria-hidden /> Payments
                    </button>
                  )}
                  {o.source === "pos" && (
                    <span className="flex items-center gap-1 rounded-lg bg-surface-2 px-2 py-1 font-semibold text-ink-muted">
                      <Store className="size-3" aria-hidden /> Counter
                    </span>
                  )}
                  {canShowPaymentQr(o) && (
                    <button
                      type="button"
                      onClick={() => setQrFor(o)}
                      className="flex items-center gap-1 rounded-lg border border-line px-2 py-1 font-semibold text-ink hover:bg-surface-2"
                    >
                      <QrCode className="size-3" aria-hidden /> Payment QR
                    </button>
                  )}
                  {o.payment_status === "unpaid" &&
                    o.status !== "cancelled" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void setPayment(o, "paid")}
                        className="ml-auto rounded-lg border border-success/40 px-2.5 py-1 font-bold text-success-ink hover:bg-success-soft disabled:opacity-50"
                      >
                        {paymentProgress(o).partial ? "Mark rest paid" : "Mark paid"}
                      </button>
                    )}
                  {o.payment_status === "paid" && isManager && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void setPayment(o, "refunded")}
                      className="ml-auto rounded-lg px-2.5 py-1 font-semibold text-ink-muted hover:bg-surface-2 disabled:opacity-50"
                    >
                      Mark refunded
                    </button>
                  )}
                </div>

                {
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                    {next.map((s, i) => (
                      <button
                        key={s}
                        type="button"
                        disabled={busy}
                        onClick={() => void setStatus(o, s)}
                        className={cn(
                          "flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition active:scale-[0.98] disabled:opacity-60",
                          i === 0
                            ? "bg-brand text-on-brand shadow-card hover:bg-brand-hover"
                            : "border border-line-strong text-ink hover:bg-surface-2",
                        )}
                      >
                        {busy && i === 0 && <Spinner />}
                        {STATUS_ACTION[s] ?? STATUS_LABEL[s] ?? s}
                      </button>
                    ))}
                    {billing.orderEdits && canEditOrder(o) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setCreated(null);
                          setEditFor(o);
                        }}
                        className="flex items-center gap-1.5 rounded-xl border border-line-strong px-3 py-2 text-xs font-bold text-ink transition hover:bg-surface-2 disabled:opacity-60"
                      >
                        <Pencil className="size-3.5" aria-hidden /> Edit
                      </button>
                    )}
                    {canGenerateBill(o) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void generateBill(o)}
                        className="flex items-center gap-1.5 rounded-xl border border-brand/50 bg-brand-soft px-3 py-2 text-xs font-bold text-brand-soft-ink transition hover:bg-brand hover:text-on-brand disabled:opacity-60"
                      >
                        <FileText className="size-3.5" aria-hidden /> Generate bill
                      </button>
                    )}
                    {showKot(o) && (
                      <button
                        type="button"
                        onClick={() => kot(o)}
                        className="flex items-center gap-1.5 rounded-xl border border-line-strong px-3 py-2 text-xs font-bold text-ink transition hover:bg-surface-2"
                      >
                        <ChefHat className="size-3.5" aria-hidden /> Kitchen ticket
                      </button>
                    )}
                    {o.status !== "cancelled" && (
                      <button
                        type="button"
                        disabled={canGenerateBill(o)}
                        onClick={() => print(o)}
                        title={canGenerateBill(o) ? "Generate the bill first" : undefined}
                        className="flex items-center gap-1.5 rounded-xl border border-line-strong px-3 py-2 text-xs font-bold text-ink transition hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                      >
                        <Printer className="size-3.5" aria-hidden /> Print bill
                      </button>
                    )}
                    {isManager && billing.gstDocs && o.attributes?.invoice_no && (
                      <button
                        type="button"
                        onClick={() => setCreditFor(o)}
                        className="flex items-center gap-1.5 rounded-xl border border-line-strong px-3 py-2 text-xs font-bold text-ink transition hover:bg-surface-2"
                      >
                        <ReceiptText className="size-3.5" aria-hidden /> Credit note
                        {Number(o.attributes.credited) > 0 && <span className="font-semibold text-ink-muted">· {formatINR(Number(o.attributes.credited))}</span>}
                      </button>
                    )}
                    {canCancel && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void setStatus(o, "cancelled")}
                        className="ml-auto rounded-xl px-3 py-2 text-xs font-semibold text-danger-ink hover:bg-danger-soft disabled:opacity-60"
                      >
                        Cancel order
                      </button>
                    )}
                  </div>
                }
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

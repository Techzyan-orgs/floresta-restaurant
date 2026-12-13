"use client";

import { Download, Printer } from "lucide-react";
import { useCallback, useState } from "react";
import { Loading, Notice, errorText, inputClass, useLoader } from "@/components/admin/ui";
import { Modal } from "@shared/components/ui/Modal";
import { cn, formatINR } from "@shared/lib/format";
import { apiGet } from "@/lib/api";
import { printDailyClose } from "@/lib/admin/bill";
import { downloadCsv, toCsv } from "@/lib/admin/csv";
import type { DailyClose } from "@/lib/admin/reports";
import { PAYMENT_MODE_LABEL, orderTypeLabel } from "@/lib/admin/types";

type Res = { date: string; outlet: string; truncated: boolean; report: DailyClose };

const todayIst = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

/** Daily closing report (managers): sales, money received by method, voids and dues for one day. */
export function DailyCloseModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} labelledBy="dayclose-title" size="2xl">
      {open && <DailyCloseView />}
    </Modal>
  );
}

function DailyCloseView() {
  const [date, setDate] = useState(todayIst);
  const [data, setData] = useState<Res | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [popup, setPopup] = useState(false);

  const load = useCallback(async () => {
    setData(null);
    setError(null);
    try {
      setData(await apiGet<Res>("orders/daily-close", { date }));
    } catch (err) {
      setError(errorText(err));
    }
  }, [date]);
  useLoader(load);

  const r = data?.report;
  const exportCsv = () => {
    if (!r || !data) return;
    const rows: (string | number)[][] = [
      ["Sales", "Orders", r.orders.count, r.orders.gross],
      ...r.byType.map((t) => ["Sales by type", orderTypeLabel({ order_type: t.type, attributes: {} }), t.count, t.total]),
      ["Sales", "Discounts", "", r.orders.discount],
      ["Sales", "GST in sales", "", r.orders.gst],
      ["Cancelled", "", r.cancelled.count, r.cancelled.total],
      ["Refunded", "", r.refunded.count, r.refunded.total],
      ...r.received.map((m) => ["Received", PAYMENT_MODE_LABEL[m.method], m.count, m.amount]),
      ["Received", "Total", "", r.receivedTotal],
      ...r.paidNoEntry.map((m) => ["Marked paid, no amount entry", PAYMENT_MODE_LABEL[m.method], m.count, m.amount]),
      ...r.voided.map((v) => ["Voided payment", `${v.order_ref} ${PAYMENT_MODE_LABEL[v.method]} ${v.reason}`, "", v.amount]),
      ...r.dues.map((d) => ["Due", `${d.order_ref} ${d.name} ${d.phone}`, "", d.due]),
      ["Due", "Total", r.dues.length, r.duesTotal],
    ];
    downloadCsv(`floresta-day-close-${data.date}.csv`, toCsv(["Section", "Detail", "Count", "Amount"], rows));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="dayclose-title" className="font-display text-lg font-semibold text-ink">
            Daily closing report
          </h2>
          <p className="text-xs text-ink-subtle">Orders placed and money recorded on the day (India time), for this outlet.</p>
        </div>
        <div className="flex items-center gap-2">
          <input type="date" value={date} max={todayIst()} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Day" className={cn(inputClass, "w-auto")} />
          <button
            type="button"
            disabled={!r}
            onClick={exportCsv}
            className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-muted hover:text-ink disabled:opacity-50"
          >
            <Download className="size-3.5" aria-hidden /> CSV
          </button>
          <button
            type="button"
            disabled={!r}
            onClick={() => data && setPopup(!printDailyClose(data.report, { date: data.date, outlet: data.outlet }))}
            className="flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-bold text-on-brand hover:bg-brand-hover disabled:opacity-50"
          >
            <Printer className="size-3.5" aria-hidden /> Print
          </button>
        </div>
      </div>
      {popup && <Notice tone="error">Your browser blocked the print window. Allow pop-ups for this site, then try again.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data?.truncated && <Notice tone="error">More than 5,000 orders on this day: the report is incomplete.</Notice>}
      {r && (
        <div className="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
          <Box title="Sales">
            <Row k={`Orders (${r.orders.count})`} v={r.orders.gross} strong />
            {r.byType.map((t) => (
              <Row key={t.type} k={`${orderTypeLabel({ order_type: t.type, attributes: {} })} (${t.count})`} v={t.total} sub />
            ))}
            <Row k="Discounts given" v={r.orders.discount} />
            <Row k="GST in sales" v={r.orders.gst} />
            <Row k={`Cancelled (${r.cancelled.count})`} v={r.cancelled.total} />
            <Row k={`Refunded (${r.refunded.count})`} v={r.refunded.total} />
          </Box>
          <Box title="Money received today">
            {r.received.length === 0 && <p className="text-ink-subtle">No payments recorded.</p>}
            {r.received.map((m) => (
              <Row key={m.method} k={`${PAYMENT_MODE_LABEL[m.method]} (${m.count})`} v={m.amount} />
            ))}
            <Row k="Total received" v={r.receivedTotal} strong />
            {r.paidNoEntry.length > 0 && (
              <>
                <p className="mt-2 text-xs text-ink-muted">Marked paid without an amount entry (counted at the full bill):</p>
                {r.paidNoEntry.map((m) => (
                  <Row key={m.method} k={`${PAYMENT_MODE_LABEL[m.method]} (${m.count})`} v={m.amount} sub />
                ))}
              </>
            )}
            <p className="mt-2 text-xs text-ink-subtle">Includes part payments for orders from earlier days. Count the cash drawer against “Cash”.</p>
          </Box>
          {r.voided.length > 0 && (
            <Box title="Voided payments">
              {r.voided.map((v, i) => (
                <Row key={i} k={`${v.order_ref} · ${PAYMENT_MODE_LABEL[v.method]}${v.reason ? ` · ${v.reason}` : ""}`} v={v.amount} />
              ))}
            </Box>
          )}
          <Box title={`Still due (${r.dues.length})`}>
            {r.dues.length === 0 && <p className="text-ink-subtle">Everything from this day is paid.</p>}
            {r.dues.map((d) => (
              <Row key={d.order_ref} k={`${d.order_ref}${d.name ? ` · ${d.name}` : ""}${d.phone && d.phone !== "0000000000" ? ` · ${d.phone}` : ""}`} v={d.due} />
            ))}
            {r.dues.length > 0 && <Row k="Total due" v={r.duesTotal} strong />}
          </Box>
        </div>
      )}
    </div>
  );
}

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line p-3">
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-muted">{title}</h3>
      <dl className="space-y-1">{children}</dl>
    </section>
  );
}

function Row({ k, v, strong, sub }: { k: string; v: number; strong?: boolean; sub?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", strong && "border-t border-line pt-1 font-bold text-ink", sub && "pl-3 text-xs text-ink-muted")}>
      <dt className="min-w-0 truncate">{k}</dt>
      <dd className="tabular-nums">{formatINR(v)}</dd>
    </div>
  );
}

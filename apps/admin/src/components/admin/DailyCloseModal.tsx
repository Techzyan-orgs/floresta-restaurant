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
import { useT } from "@/lib/i18n/I18nProvider";
import * as L from "@/lib/i18n/labels";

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
  const t = useT();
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
            {t("dc.title")}
          </h2>
          <p className="text-xs text-ink-subtle">{t("dc.hint")}</p>
        </div>
        <div className="flex items-center gap-2">
          <input type="date" value={date} max={todayIst()} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label={t("dc.day")} className={cn(inputClass, "w-auto")} />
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
            <Printer className="size-3.5" aria-hidden /> {t("common.print")}
          </button>
        </div>
      </div>
      {popup && <Notice tone="error">{t("dc.popup")}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data?.truncated && <Notice tone="error">{t("dc.truncated")}</Notice>}
      {r && (
        <div className="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
          <Box title={t("dc.sales")}>
            <Row k={t("dc.orders", { n: r.orders.count })} v={r.orders.gross} strong />
            {r.byType.map((bt) => (
              <Row key={bt.type} k={`${L.orderTypeLabel(t, { order_type: bt.type, attributes: {} })} (${bt.count})`} v={bt.total} sub />
            ))}
            <Row k={t("dc.discounts")} v={r.orders.discount} />
            <Row k={t("dc.gst")} v={r.orders.gst} />
            <Row k={t("dc.cancelled", { n: r.cancelled.count })} v={r.cancelled.total} />
            <Row k={t("dc.refunded", { n: r.refunded.count })} v={r.refunded.total} />
          </Box>
          <Box title={t("dc.received")}>
            {r.received.length === 0 && <p className="text-ink-subtle">{t("dc.noPayments")}</p>}
            {r.received.map((m) => (
              <Row key={m.method} k={`${L.paymentModeLabel(t, m.method)} (${m.count})`} v={m.amount} />
            ))}
            <Row k={t("dc.totalReceived")} v={r.receivedTotal} strong />
            {r.paidNoEntry.length > 0 && (
              <>
                <p className="mt-2 text-xs text-ink-muted">{t("dc.paidNoEntry")}</p>
                {r.paidNoEntry.map((m) => (
                  <Row key={m.method} k={`${L.paymentModeLabel(t, m.method)} (${m.count})`} v={m.amount} sub />
                ))}
              </>
            )}
            <p className="mt-2 text-xs text-ink-subtle">{t("dc.drawer")}</p>
          </Box>
          {r.voided.length > 0 && (
            <Box title={t("dc.voided")}>
              {r.voided.map((v, i) => (
                <Row key={i} k={`${v.order_ref} · ${L.paymentModeLabel(t, v.method)}${v.reason ? ` · ${v.reason}` : ""}`} v={v.amount} />
              ))}
            </Box>
          )}
          <Box title={t("dc.stillDue", { n: r.dues.length })}>
            {r.dues.length === 0 && <p className="text-ink-subtle">{t("dc.allPaid")}</p>}
            {r.dues.map((d) => (
              <Row key={d.order_ref} k={`${d.order_ref}${d.name ? ` · ${d.name}` : ""}${d.phone && d.phone !== "0000000000" ? ` · ${d.phone}` : ""}`} v={d.due} />
            ))}
            {r.dues.length > 0 && <Row k={t("dc.totalDue")} v={r.duesTotal} strong />}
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

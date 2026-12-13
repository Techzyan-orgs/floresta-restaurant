/**
 * Reports built only from what the database recorded (no estimates):
 *   - buildDailyClose: one day's sales, money received by method, voids and dues;
 *   - buildSacSummary: GSTR-1 Table 12 style summary by SAC and rate, B2B / B2C.
 * An invoice whose tax can't be tied to one SAC without guessing is listed for review
 * instead of being split.
 */
import { RESTAURANT_SAC } from "./billing";
import { paymentProgress, type OrderRow } from "./types";

const r2 = (n: number) => Math.round(n * 100) / 100;
const n = (v: unknown) => (v == null || v === "" ? 0 : Number(v)) || 0;

export type PayMethod = "cash" | "upi" | "card" | "online";

export interface DayPayment {
  id: string;
  order_id: string;
  order_ref?: string | null;
  amount: number | string;
  method: PayMethod;
  voided_at: string | null;
  void_reason?: string | null;
  recorded_by_name?: string | null;
  created_at: string;
}

export interface DailyClose {
  orders: { count: number; gross: number; discount: number; gst: number };
  byType: { type: OrderRow["order_type"]; count: number; total: number }[];
  cancelled: { count: number; total: number };
  refunded: { count: number; total: number };
  received: { method: PayMethod; amount: number; count: number }[];
  receivedTotal: number;
  /** Orders marked paid without a payment entry (before part payments, or the one-click "paid") */
  paidNoEntry: { method: PayMethod; amount: number; count: number }[];
  voided: { order_ref: string; amount: number; method: PayMethod; reason: string; by: string }[];
  dues: { order_ref: string; name: string; phone: string; total: number; paid: number; due: number }[];
  duesTotal: number;
}

const METHODS: PayMethod[] = ["cash", "upi", "card", "online"];

/**
 * @param orders   orders placed on the day (this outlet)
 * @param payments payments recorded on the day, plus every payment of those orders
 * @param dayStart / dayEnd the day's bounds (ISO)
 */
export function buildDailyClose(orders: OrderRow[], payments: DayPayment[], dayStart: string, dayEnd: string): DailyClose {
  const t0 = new Date(dayStart).getTime();
  const t1 = new Date(dayEnd).getTime();
  const inDay = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= t0 && t < t1;
  };
  const live = orders.filter((o) => o.status !== "cancelled" && o.payment_status !== "refunded");
  const byType = new Map<OrderRow["order_type"], { count: number; total: number }>();
  for (const o of live) {
    const b = byType.get(o.order_type) ?? { count: 0, total: 0 };
    b.count += 1;
    b.total = r2(b.total + n(o.total));
    byType.set(o.order_type, b);
  }
  const sum = (list: OrderRow[], f: (o: OrderRow) => number) => r2(list.reduce((s, o) => s + f(o), 0));
  const cancelled = orders.filter((o) => o.status === "cancelled");
  const refunded = orders.filter((o) => o.status !== "cancelled" && o.payment_status === "refunded");

  const received = new Map<PayMethod, { amount: number; count: number }>();
  const voided: DailyClose["voided"] = [];
  const hasEntry = new Set<string>();
  for (const p of payments) {
    hasEntry.add(p.order_id);
    if (!inDay(p.created_at)) continue;
    if (p.voided_at) {
      voided.push({ order_ref: p.order_ref ?? "", amount: n(p.amount), method: p.method, reason: p.void_reason ?? "", by: p.recorded_by_name ?? "" });
      continue;
    }
    const b = received.get(p.method) ?? { amount: 0, count: 0 };
    b.amount = r2(b.amount + n(p.amount));
    b.count += 1;
    received.set(p.method, b);
  }
  const noEntry = new Map<PayMethod, { amount: number; count: number }>();
  for (const o of live) {
    if (o.payment_status !== "paid" || hasEntry.has(o.id)) continue;
    const b = noEntry.get(o.payment_mode) ?? { amount: 0, count: 0 };
    b.amount = r2(b.amount + n(o.total));
    b.count += 1;
    noEntry.set(o.payment_mode, b);
  }
  const dues = live
    .map((o) => ({ o, p: paymentProgress(o) }))
    .filter(({ p }) => p.due > 0)
    .map(({ o, p }) => ({ order_ref: o.order_ref, name: o.customer_name?.trim() ?? "", phone: o.customer_phone ?? "", total: p.total, paid: p.paid, due: p.due }));
  const list = (m: Map<PayMethod, { amount: number; count: number }>) => METHODS.filter((k) => m.has(k)).map((k) => ({ method: k, ...m.get(k)! }));
  const rec = list(received);
  return {
    orders: { count: live.length, gross: sum(live, (o) => n(o.total)), discount: sum(live, (o) => n(o.discount_amount)), gst: sum(live, (o) => n(o.tax_amount)) },
    byType: [...byType.entries()].map(([type, v]) => ({ type, ...v })),
    cancelled: { count: cancelled.length, total: sum(cancelled, (o) => n(o.total)) },
    refunded: { count: refunded.length, total: sum(refunded, (o) => n(o.total)) },
    received: rec,
    receivedTotal: r2(rec.reduce((s, x) => s + x.amount, 0)),
    paidNoEntry: list(noEntry),
    voided,
    dues,
    duesTotal: r2(dues.reduce((s, d) => s + d.due, 0)),
  };
}

// ---------------------------------------------------------------------------
// SAC-wise summary (GSTR-1 Table 12)
// ---------------------------------------------------------------------------

export const SAC_DESCRIPTION: Record<string, string> = {
  "996331": "Restaurant / food service",
  "996311": "Room / accommodation",
  "996332": "Food service in hotel premises",
  "996334": "Catering / outdoor catering",
  "996337": "Other contract food service",
};

export interface SacRow {
  kind: "B2B" | "B2C";
  sac: string;
  description: string;
  rate: number;
  invoices: number;
  taxable: number;
  cgst: number;
  sgst: number;
  value: number;
}
export interface SacSummary {
  rows: SacRow[];
  totals: { taxable: number; cgst: number; sgst: number; value: number };
  /** Invoices left out because their tax can't be tied to a SAC without guessing */
  review: { invoice_no: string; reason: string }[];
}

type GstRate = { rate: number; taxable: number; cgst: number; sgst: number };

/** Same as private.order_gst_rates: the rate breakdown stored on the order */
export function orderGstRates(gst: unknown): GstRate[] {
  if (!gst || typeof gst !== "object") return [];
  const g = gst as Record<string, unknown>;
  if (Array.isArray(g.rates)) return g.rates.map((r: Record<string, unknown>) => ({ rate: n(r.rate), taxable: n(r.taxable), cgst: n(r.cgst), sgst: n(r.sgst) }));
  return [{ rate: n(g.cgst_rate) * 2, taxable: n(g.taxable), cgst: n(g.cgst), sgst: n(g.sgst) }];
}

export function buildSacSummary(orders: OrderRow[]): SacSummary {
  const acc = new Map<string, SacRow & { ids: Set<string> }>();
  const review: SacSummary["review"] = [];
  const add = (o: OrderRow, sac: string, r: GstRate) => {
    const kind = o.attributes?.buyer?.gstin ? "B2B" : "B2C";
    const key = `${kind}|${sac}|${r.rate}`;
    const row = acc.get(key) ?? { kind, sac, description: SAC_DESCRIPTION[sac] ?? "", rate: r.rate, invoices: 0, taxable: 0, cgst: 0, sgst: 0, value: 0, ids: new Set<string>() };
    row.ids.add(o.id);
    row.taxable = r2(row.taxable + r.taxable);
    row.cgst = r2(row.cgst + r.cgst);
    row.sgst = r2(row.sgst + r.sgst);
    acc.set(key, row);
  };

  for (const o of orders) {
    if (!o.attributes?.invoice_no || o.status === "cancelled") continue;
    const rates = orderGstRates(o.attributes.gst).filter((r) => r.taxable > 0 || r.cgst > 0);
    if (!rates.length) continue;
    const custom = o.order_type === "custom";
    // Amount per SAC on the bill (menu orders are all restaurant service)
    const bySac = new Map<string, number>();
    for (const it of o.order_items ?? []) {
      const sac = it.sac || (custom ? "" : RESTAURANT_SAC);
      bySac.set(sac, n(bySac.get(sac)) + n(it.line_total));
    }
    if (!bySac.size) bySac.set(custom ? "" : RESTAURANT_SAC, 1);
    if (bySac.has("")) {
      review.push({ invoice_no: o.attributes.invoice_no, reason: "A line has no SAC code" });
      continue;
    }
    if (bySac.size === 1) {
      const sac = [...bySac.keys()][0];
      for (const r of rates) add(o, sac, r);
      continue;
    }
    if (rates.length > 1) {
      review.push({ invoice_no: o.attributes.invoice_no, reason: "Several SAC codes at different GST rates on one bill" });
      continue;
    }
    // One rate, several SACs: split that rate's figures by each SAC's share of the lines;
    // the last SAC takes the rounding so the bill's totals match exactly.
    const r = rates[0];
    const entries = [...bySac.entries()];
    const base = entries.reduce((s, [, v]) => s + v, 0) || 1;
    let left = { taxable: r.taxable, cgst: r.cgst, sgst: r.sgst };
    entries.forEach(([sac, amt], i) => {
      const last = i === entries.length - 1;
      const part = last
        ? left
        : { taxable: r2((r.taxable * amt) / base), cgst: r2((r.cgst * amt) / base), sgst: r2((r.sgst * amt) / base) };
      left = { taxable: r2(left.taxable - part.taxable), cgst: r2(left.cgst - part.cgst), sgst: r2(left.sgst - part.sgst) };
      add(o, sac, { rate: r.rate, ...part });
    });
  }

  const rows = [...acc.values()]
    .map(({ ids, ...row }) => ({ ...row, invoices: ids.size, value: r2(row.taxable + row.cgst + row.sgst) }))
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.sac.localeCompare(b.sac) || a.rate - b.rate);
  const t = rows.reduce((s, x) => ({ taxable: s.taxable + x.taxable, cgst: s.cgst + x.cgst, sgst: s.sgst + x.sgst, value: s.value + x.value }), { taxable: 0, cgst: 0, sgst: 0, value: 0 });
  return { rows, totals: { taxable: r2(t.taxable), cgst: r2(t.cgst), sgst: r2(t.sgst), value: r2(t.value) }, review };
}

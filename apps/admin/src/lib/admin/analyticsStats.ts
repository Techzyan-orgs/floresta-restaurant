import { addDaysKey } from "@/lib/admin/dateRange";
import { istDateKey, num, type OrderRow } from "@/lib/admin/types";

/**
 * Analytics figures, exactly as the Analytics page has always calculated them, run on
 * the server (GET /api/admin/analytics) so only the results reach the browser.
 *
 * Two steps: the totals of a period (AnalyticsSummary), which the database works out
 * in one call (api.analytics_summary_v1) or summarizeOrders() works out from the order
 * rows; then analyticsFromSummary() lays them out for the page.
 */
export type AnalyticsOrder = Pick<OrderRow, "id" | "status" | "order_type" | "payment_mode" | "payment_status" | "total" | "discount_amount" | "created_at"> & {
  order_items: { item_name: string; quantity: number; line_total: number }[];
};

export interface AnalyticsSummary {
  /** Time of the first order in the period (any status); null when there is none */
  first_at: string | null;
  revenue: number;
  discounts: number;
  /** Completed, not refunded */
  count: number;
  cancelled: number;
  refunded: number;
  open_count: number;
  open_value: number;
  /** Revenue of completed orders per India-time day (YYYY-MM-DD) */
  days: { day: string; revenue: number; orders: number }[];
  /** Ten dishes sold most, most first */
  top: { name: string; qty: number; revenue: number }[];
  types: [OrderRow["order_type"], number][];
  payments: [OrderRow["payment_mode"], number][];
}

const dayLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
/** Longer than this many days, the revenue chart shows one bar per month */
const MAX_DAY_BARS = 92;

/** The period's totals from its order rows (oldest first), as api.analytics_summary_v1 returns them. */
export function summarizeOrders(orders: AnalyticsOrder[]): AnalyticsSummary {
  // Revenue = completed orders that weren't refunded. Orders still being handled are counted separately.
  const valid = orders.filter((o) => o.status === "completed" && o.payment_status !== "refunded");
  const open = orders.filter((o) => o.status !== "completed" && o.status !== "cancelled");

  const days = new Map<string, { day: string; revenue: number; orders: number }>();
  for (const o of valid) {
    const key = istDateKey(o.created_at);
    const d = days.get(key) ?? { day: key, revenue: 0, orders: 0 };
    d.revenue += num(o.total);
    d.orders += 1;
    days.set(key, d);
  }

  const dishes = new Map<string, { name: string; qty: number; revenue: number }>();
  for (const o of valid)
    for (const it of o.order_items ?? []) {
      const d = dishes.get(it.item_name) ?? { name: it.item_name, qty: 0, revenue: 0 };
      d.qty += it.quantity;
      d.revenue += num(it.line_total);
      dishes.set(it.item_name, d);
    }

  const split = <K extends string>(key: (o: AnalyticsOrder) => K): [K, number][] => {
    const m = new Map<K, number>();
    valid.forEach((o) => m.set(key(o), (m.get(key(o)) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };

  return {
    first_at: orders[0]?.created_at ?? null,
    revenue: valid.reduce((s, o) => s + num(o.total), 0),
    discounts: valid.reduce((s, o) => s + num(o.discount_amount), 0),
    count: valid.length,
    cancelled: orders.filter((o) => o.status === "cancelled").length,
    refunded: orders.filter((o) => o.status === "completed" && o.payment_status === "refunded").length,
    open_count: open.length,
    open_value: open.reduce((s, o) => s + num(o.total), 0),
    days: [...days.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)),
    top: [...dishes.values()].sort((a, b) => b.qty - a.qty).slice(0, 10),
    types: split((o) => o.order_type),
    payments: split((o) => o.payment_mode),
  };
}

/** The page's figures from a period's totals. */
export function analyticsFromSummary(s: AnalyticsSummary, fromKey: string | null, toKey: string) {
  const revenue = num(s.revenue);
  const count = num(s.count);

  // One bar per day, or per month for long ranges. "All time" starts at the first order.
  const start = fromKey ?? (s.first_at ? istDateKey(s.first_at) : toKey);
  const dayKeys: string[] = [];
  for (let k = start; k <= toKey && dayKeys.length < 5000; k = addDaysKey(k, 1)) dayKeys.push(k);
  const monthly = dayKeys.length > MAX_DAY_BARS;
  const bucketOf = (dayKey: string) => (monthly ? dayKey.slice(0, 7) : dayKey);
  const days = [...new Set(dayKeys.map(bucketOf))].map((key) => ({
    key,
    label: monthly ? monthLabel.format(new Date(`${key}-01T00:00:00Z`)) : dayLabel.format(new Date(`${key}T00:00:00Z`)),
    revenue: 0,
    orders: 0,
  }));
  const byKey = new Map(days.map((d) => [d.key, d]));
  for (const x of s.days ?? []) {
    const d = byKey.get(bucketOf(x.day));
    if (d) {
      d.revenue += num(x.revenue);
      d.orders += num(x.orders);
    }
  }

  const top = (s.top ?? []).map((t) => ({ name: t.name, qty: num(t.qty), revenue: num(t.revenue) }));
  const pairs = <K extends string>(v: [K, number][] | null | undefined) => (v ?? []).map(([k, n]) => [k, num(n)] as [K, number]);

  return {
    revenue,
    discounts: num(s.discounts),
    count,
    cancelled: num(s.cancelled),
    refunded: num(s.refunded),
    openCount: num(s.open_count),
    openValue: num(s.open_value),
    aov: count ? revenue / count : 0,
    days,
    monthly,
    maxDay: Math.max(1, ...days.map((d) => d.revenue)),
    top,
    maxTop: Math.max(1, ...top.map((t) => t.qty)),
    types: pairs(s.types),
    payments: pairs(s.payments),
  };
}

export function analyticsStats(orders: AnalyticsOrder[], fromKey: string | null, toKey: string) {
  return analyticsFromSummary(summarizeOrders(orders), fromKey, toKey);
}

export type AnalyticsStats = ReturnType<typeof analyticsStats>;

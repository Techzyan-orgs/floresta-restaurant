import { addDaysKey } from "@/lib/admin/dateRange";
import { istDateKey, num, type OrderRow } from "@/lib/admin/types";

/**
 * Analytics figures, exactly as the Analytics page has always calculated them, run on
 * the server (GET /api/admin/analytics) so only the results reach the browser.
 */
export type AnalyticsOrder = Pick<OrderRow, "id" | "status" | "order_type" | "payment_mode" | "payment_status" | "total" | "discount_amount" | "created_at"> & {
  order_items: { item_name: string; quantity: number; line_total: number }[];
};

const dayLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
/** Longer than this many days, the revenue chart shows one bar per month */
const MAX_DAY_BARS = 92;

export function analyticsStats(orders: AnalyticsOrder[], fromKey: string | null, toKey: string) {

    // Revenue = completed orders that weren't refunded. Orders still being handled are counted separately.
    const valid = orders.filter(
      (o) => o.status === "completed" && o.payment_status !== "refunded",
    );
    const open = orders.filter(
      (o) => o.status !== "completed" && o.status !== "cancelled",
    );
    const revenue = valid.reduce((s, o) => s + num(o.total), 0);
    const discounts = valid.reduce((s, o) => s + num(o.discount_amount), 0);

    // One bar per day, or per month for long ranges. "All time" starts at the first order.
    const start =
      fromKey ?? (orders.length ? istDateKey(orders[0].created_at) : toKey);
    const dayKeys: string[] = [];
    for (
      let k = start;
      k <= toKey && dayKeys.length < 5000;
      k = addDaysKey(k, 1)
    )
      dayKeys.push(k);
    const monthly = dayKeys.length > MAX_DAY_BARS;
    const bucketOf = (dayKey: string) =>
      monthly ? dayKey.slice(0, 7) : dayKey;
    const days = [...new Set(dayKeys.map(bucketOf))].map((key) => ({
      key,
      label: monthly
        ? monthLabel.format(new Date(`${key}-01T00:00:00Z`))
        : dayLabel.format(new Date(`${key}T00:00:00Z`)),
      revenue: 0,
      orders: 0,
    }));
    const byKey = new Map(days.map((d) => [d.key, d]));
    for (const o of valid) {
      const d = byKey.get(bucketOf(istDateKey(o.created_at)));
      if (d) {
        d.revenue += num(o.total);
        d.orders += 1;
      }
    }

    const dishes = new Map<
      string,
      { name: string; qty: number; revenue: number }
    >();
    for (const o of valid)
      for (const it of o.order_items ?? []) {
        const d = dishes.get(it.item_name) ?? {
          name: it.item_name,
          qty: 0,
          revenue: 0,
        };
        d.qty += it.quantity;
        d.revenue += num(it.line_total);
        dishes.set(it.item_name, d);
      }
    const top = [...dishes.values()].sort((a, b) => b.qty - a.qty).slice(0, 10);

    const split = <K extends string>(key: (o: AnalyticsOrder) => K) => {
      const m = new Map<K, number>();
      valid.forEach((o) => m.set(key(o), (m.get(key(o)) ?? 0) + 1));
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };

    return {
      revenue,
      discounts,
      count: valid.length,
      cancelled: orders.filter((o) => o.status === "cancelled").length,
      refunded: orders.filter(
        (o) => o.status === "completed" && o.payment_status === "refunded",
      ).length,
      openCount: open.length,
      openValue: open.reduce((s, o) => s + num(o.total), 0),
      aov: valid.length ? revenue / valid.length : 0,
      days,
      monthly,
      maxDay: Math.max(1, ...days.map((d) => d.revenue)),
      top,
      maxTop: Math.max(1, ...top.map((t) => t.qty)),
      types: split((o) => o.order_type),
      payments: split((o) => o.payment_mode),
    };
}

export type AnalyticsStats = ReturnType<typeof analyticsStats>;

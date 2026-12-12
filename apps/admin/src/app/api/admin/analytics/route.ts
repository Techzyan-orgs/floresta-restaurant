import { z } from "zod";
import { analyticsStats, type AnalyticsOrder } from "@/lib/admin/analyticsStats";
import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { fetchAll } from "@/lib/server/fetchAll";
import { DateKey, Iso } from "@/lib/server/schemas";

const Input = z.strictObject({ from: Iso.optional(), to: Iso.optional(), fromKey: DateKey.optional(), toKey: DateKey });

/**
 * Analytics for a date range (managers and owners). Every order in the range is read
 * here (up to 20,000) and summed up with the same calculation the page always used;
 * only the figures go to the browser.
 */
export const GET = adminGet({ role: "manager", input: Input, limit: { windowS: 60, max: 30 } }, async ({ db, input, branch }) => {
  const b = await branch();
  const { rows, truncated } = await fetchAll<AnalyticsOrder>((from, to) => {
    let q = db
      .from("orders")
      .select("id, status, order_type, payment_mode, payment_status, total, discount_amount, created_at, order_items(item_name, quantity, line_total)")
      .eq("cafe_id", cafeId())
      .eq("branch_id", b.id);
    if (input.from) q = q.gte("created_at", input.from);
    if (input.to) q = q.lt("created_at", input.to);
    return q.order("created_at").order("id").range(from, to) as unknown as PromiseLike<{ data: AnalyticsOrder[] | null; error: unknown }>;
  }, 20_000, "analytics");
  return { stats: analyticsStats(rows, input.fromKey ?? null, input.toKey), truncated };
});

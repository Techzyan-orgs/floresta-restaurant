import { z } from "zod";
import { analyticsFromSummary, analyticsStats, type AnalyticsOrder, type AnalyticsSummary } from "@/lib/admin/analyticsStats";
import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { fetchAll } from "@/lib/server/fetchAll";
import { tryRpc } from "@/lib/server/rpc";
import { DateKey, Iso } from "@/lib/server/schemas";

const Input = z.strictObject({ from: Iso.optional(), to: Iso.optional(), fromKey: DateKey.optional(), toKey: DateKey });

/**
 * Analytics for a date range (managers and owners). The database adds the period up in
 * one call (api.analytics_summary_v1, every order counted); with an older database every
 * order in the range is read here (up to 20,000) and summed up the same way. Only the
 * figures go to the browser.
 */
export const GET = adminGet({ role: "manager", input: Input, limit: { windowS: 60, max: 30 } }, async ({ db, input, branch }) => {
  const b = await branch();
  const summary = await tryRpc<AnalyticsSummary>(db, "analytics_summary_v1", {
    p_cafe_id: cafeId(),
    p_branch_id: b.id,
    p_from: input.from ?? null,
    p_to: input.to ?? null,
  });
  if (summary.ok) return { stats: analyticsFromSummary(summary.data, input.fromKey ?? null, input.toKey), truncated: false };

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

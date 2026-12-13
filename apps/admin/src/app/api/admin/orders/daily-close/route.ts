import { z } from "zod";
import { ORDER_WITH_ITEMS, type OrderRow } from "@/lib/admin/types";
import { buildDailyClose, type DayPayment } from "@/lib/admin/reports";
import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { fetchAll } from "@/lib/server/fetchAll";
import { tryRpc } from "@/lib/server/rpc";
import { DateKey } from "@/lib/server/schemas";

const Input = z.strictObject({ date: DateKey });

type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;
const PAY_COLUMNS = "id, order_id, amount, method, voided_at, void_reason, recorded_by_name, created_at";

/**
 * Daily closing report for this outlet (managers): one India-time day. The database
 * returns the day's orders and payments in one call (api.daily_close_data_v1); with an
 * older database they are read here page by page as before.
 */
export const GET = adminGet({ input: Input, role: "manager" }, async ({ db, input, branch }) => {
  const id = cafeId();
  const b = await branch();
  const start = new Date(`${input.date}T00:00:00+05:30`).toISOString();
  const end = new Date(new Date(start).getTime() + 86_400_000).toISOString();

  const one = await tryRpc<{ orders: OrderRow[] | null; payments: DayPayment[] | null; truncated: boolean }>(db, "daily_close_data_v1", {
    p_cafe_id: id,
    p_branch_id: b.id,
    p_start: start,
    p_end: end,
  });
  if (one.ok) {
    const orders = (one.data.orders ?? []).map((o) => ({ ...o, order_items: o.order_items ?? [] }));
    const payments = (one.data.payments ?? []).map((p) => ({ ...p, order_ref: p.order_ref ?? null }));
    return { date: input.date, outlet: b.name, truncated: !!one.data.truncated, report: buildDailyClose(orders, payments, start, end) };
  }

  const { rows: orders, truncated } = await fetchAll<OrderRow>(
    (s, e) =>
      db.from("orders").select(ORDER_WITH_ITEMS).eq("cafe_id", id).eq("branch_id", b.id).gte("created_at", start).lt("created_at", end)
        .order("created_at").order("id").range(s, e) as unknown as Page<OrderRow>,
    5000,
    "orders"
  );
  // Money received today (any order) ...
  const { rows: today } = await fetchAll<DayPayment>(
    (s, e) =>
      db.from("order_payments").select(PAY_COLUMNS).eq("cafe_id", id).eq("branch_id", b.id).gte("created_at", start).lt("created_at", end)
        .order("created_at").order("id").range(s, e) as unknown as Page<DayPayment>,
    20000,
    "payments"
  );
  // ... and every payment entry of today's orders (to tell "paid without an entry" apart)
  const ids = orders.map((o) => o.id);
  const ofOrders: DayPayment[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const part = must(await db.from("order_payments").select(PAY_COLUMNS).eq("cafe_id", id).in("order_id", ids.slice(i, i + 200)), "payments") as DayPayment[] | null;
    ofOrders.push(...(part ?? []));
  }
  // Order numbers for payments against older orders
  const refs = new Map(orders.map((o) => [o.id, o.order_ref]));
  const missing = [...new Set(today.map((p) => p.order_id).filter((x) => !refs.has(x)))];
  for (let i = 0; i < missing.length; i += 200) {
    const part = must(await db.from("orders").select("id, order_ref").eq("cafe_id", id).in("id", missing.slice(i, i + 200)), "orders") as { id: string; order_ref: string }[] | null;
    for (const r of part ?? []) refs.set(r.id, r.order_ref);
  }
  const seen = new Set<string>();
  const payments = [...today, ...ofOrders]
    .filter((p) => {
      const k = p.id;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((p) => ({ ...p, order_ref: refs.get(p.order_id) ?? null }));

  return { date: input.date, outlet: b.name, truncated, report: buildDailyClose(orders, payments, start, end) };
});

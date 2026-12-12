import { z } from "zod";
import { ORDER_WITH_ITEMS, TERMINAL_STATUSES, type OrderRow } from "@/lib/admin/types";
import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { fetchAll } from "@/lib/server/fetchAll";
import { Iso, Status } from "@/lib/server/schemas";

const Input = z.strictObject({
  tab: z.union([z.literal("active"), z.literal("all"), Status]),
  from: Iso.optional(),
  to: Iso.optional(),
});

/**
 * Orders page, same rules as before:
 *   "active": every unfinished order of this outlet, oldest first, however old;
 *   otherwise: the chosen range (and status), newest first.
 * Up to 5,000 orders (truncated = there are more). Row-level security limits staff to
 * their outlets' recent and unfinished orders.
 */
export const GET = adminGet({ input: Input }, async ({ db, input, branch }) => {
  const id = cafeId();
  const b = await branch();
  const { rows, truncated } = await fetchAll<OrderRow>((start, end) => {
    if (input.tab === "active") {
      return db
        .from("orders")
        .select(ORDER_WITH_ITEMS)
        .eq("cafe_id", id)
        .eq("branch_id", b.id)
        .not("status", "in", `(${TERMINAL_STATUSES.join(",")})`)
        .order("created_at", { ascending: true })
        .order("id")
        .range(start, end) as unknown as PromiseLike<{ data: OrderRow[] | null; error: unknown }>;
    }
    let q = db.from("orders").select(ORDER_WITH_ITEMS).eq("cafe_id", id).eq("branch_id", b.id);
    if (input.from) q = q.gte("created_at", input.from);
    if (input.to) q = q.lt("created_at", input.to);
    if (input.tab !== "all") q = q.eq("status", input.tab);
    return q.order("created_at", { ascending: false }).order("id").range(start, end) as unknown as PromiseLike<{ data: OrderRow[] | null; error: unknown }>;
  }, 5000, "orders");
  return { orders: rows, truncated };
});

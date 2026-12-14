import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { CounterOrderFields } from "@/lib/server/counterOrder";
import { Iso } from "@/lib/server/schemas";

const Input = z.strictObject({
  idempotency_key: z.string().regex(/^[A-Za-z0-9_.:-]{8,100}$/),
  ...CounterOrderFields,
  status: z.enum(["pending", "confirmed"]),
  paid: z.boolean(),
  /** When the order actually happened, for one entered later (database 1.27.0; managers and owners) */
  ordered_at: Iso.optional(),
});

/**
 * Counter / phone / table order. The outlet is the portal's outlet (decided here, not by
 * the browser). api.create_staff_order_v1 prices every line from the menu, applies the
 * discount rules for the member's role, and is idempotent on the key. With ordered_at,
 * api.create_staff_order_v2 checks the earlier time and keeps both times.
 */
export const POST = adminPost({ input: Input }, async ({ db, input, branch }) => {
  const b = await branch();
  const fn = input.ordered_at ? "create_staff_order_v2" : "create_staff_order_v1";
  return must(await db.schema("api").rpc(fn, { p_cafe_id: cafeId(), p: { ...input, branch_id: b.id } }), "counter order");
});

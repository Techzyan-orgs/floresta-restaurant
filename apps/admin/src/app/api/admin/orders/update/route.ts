import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { withOrderVersion } from "@/lib/server/orderVersion";
import { Uuid } from "@/lib/server/schemas";
import { CounterOrderFields } from "@/lib/server/counterOrder";

const Input = z.strictObject({
  orderId: Uuid,
  /** The version the edit window was opened with: refused if someone changed the order since */
  version: z.number().int().min(0).optional(),
  ...CounterOrderFields,
  payment_mode: CounterOrderFields.payment_mode.optional(),
});

/**
 * "Edit order" (database 1.27.0): api.update_staff_order_v1 reprices the counter order
 * from the menu with the same rules as a new one. Refused once the bill is generated.
 */
export const POST = adminPost({ input: Input }, async ({ db, input }) => {
  const { orderId, version, ...p } = input;
  return must(
    await withOrderVersion(db.schema("api").rpc("update_staff_order_v1", { p_cafe_id: cafeId(), p_order_id: orderId, p }), version),
    "order"
  );
});

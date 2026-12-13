import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { withOrderVersion } from "@/lib/server/orderVersion";
import { Status, Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({ orderId: Uuid, status: Status, version: z.number().int().min(0).optional() });

/** Moves an order along the cafe's workflow (api.update_order_status_v1 checks the step and who may take it). */
export const POST = adminPost({ input: Input }, async ({ db, input }) => {
  return must(
    await withOrderVersion(db.schema("api").rpc("update_order_status_v1", { p_cafe_id: cafeId(), p_order_id: input.orderId, p_status: input.status }), input.version),
    "order status"
  );
});

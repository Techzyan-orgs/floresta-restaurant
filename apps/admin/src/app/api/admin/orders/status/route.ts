import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { Status, Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({ orderId: Uuid, status: Status });

/** Moves an order along the cafe's workflow (api.update_order_status_v1 checks the step and who may take it). */
export const POST = adminPost({ input: Input }, async ({ db, input }) => {
  return must(await db.schema("api").rpc("update_order_status_v1", { p_cafe_id: cafeId(), p_order_id: input.orderId, p_status: input.status }), "order status");
});

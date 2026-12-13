import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({ orderId: Uuid });

/** Releases the signed-in member's own hold on an order. */
export const POST = adminPost({ input: Input }, async ({ db, input }) => {
  return must(await db.schema("api").rpc("release_order_v1", { p_cafe_id: cafeId(), p_order_id: input.orderId }), "order");
});

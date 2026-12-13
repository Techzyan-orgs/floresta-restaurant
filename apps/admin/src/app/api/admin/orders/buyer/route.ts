import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({
  orderId: Uuid,
  buyer: z.strictObject({ name: z.string().max(200), gstin: z.string().max(20), address: z.string().max(300) }).nullable(),
});

/** Business customer for the tax invoice (name, GSTIN, address). Only before the bill is generated. */
export const POST = adminPost({ input: Input }, async ({ db, input }) => {
  return must(await db.schema("api").rpc("set_order_buyer_v1", { p_cafe_id: cafeId(), p_order_id: input.orderId, p_buyer: input.buyer }), "customer details");
});

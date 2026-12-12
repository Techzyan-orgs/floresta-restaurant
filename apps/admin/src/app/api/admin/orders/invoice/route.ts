import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({ orderId: Uuid });

/**
 * "Generate bill": api.generate_invoice_v1 issues the next tax-invoice number of the
 * cafe's financial-year series (and the GST breakdown when prices include GST).
 * Pressing it again returns the same number.
 */
export const POST = adminPost({ input: Input }, async ({ db, input }) => {
  return must(await db.schema("api").rpc("generate_invoice_v1", { p_cafe_id: cafeId(), p_order_id: input.orderId }), "bill");
});

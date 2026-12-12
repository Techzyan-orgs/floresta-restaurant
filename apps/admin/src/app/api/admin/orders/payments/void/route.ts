import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({ paymentId: Uuid, reason: z.string().trim().min(2).max(200) });

/** Voids a wrongly entered payment (managers; kept with who and why, never deleted). */
export const POST = adminPost({ input: Input, role: "manager" }, async ({ db, input }) => {
  return must(await db.schema("api").rpc("void_payment_v1", { p_cafe_id: cafeId(), p_payment_id: input.paymentId, p_reason: input.reason }), "payment");
});

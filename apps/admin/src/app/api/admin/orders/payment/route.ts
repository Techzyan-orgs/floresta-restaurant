import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({ orderId: Uuid, paymentStatus: z.enum(["unpaid", "paid", "refunded"]) });

/** Records a payment (staff) or un-marks / refunds it (managers; api.update_payment_status_v1 checks). */
export const POST = adminPost({ input: Input }, async ({ db, input }) => {
  return must(
    await db.schema("api").rpc("update_payment_status_v1", { p_cafe_id: cafeId(), p_order_id: input.orderId, p_payment_status: input.paymentStatus }),
    "payment status"
  );
});

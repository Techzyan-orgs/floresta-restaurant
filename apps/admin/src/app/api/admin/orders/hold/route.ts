import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({
  orderId: Uuid,
  purpose: z.enum(["payment", "bill", "credit_note", "status"]),
  /** The version the window was opened with; absent when renewing */
  version: z.number().int().min(0).optional(),
  takeOver: z.boolean().optional(),
});

/** Holds an order for the signed-in member for 2 minutes (or renews it). Managers may take over. */
export const POST = adminPost({ input: Input }, async ({ db, input }) => {
  return must(
    await db.schema("api").rpc("hold_order_v1", {
      p_cafe_id: cafeId(),
      p_order_id: input.orderId,
      p_purpose: input.purpose,
      p_version: input.version ?? null,
      p_take_over: input.takeOver ?? false,
    }),
    "order"
  );
});

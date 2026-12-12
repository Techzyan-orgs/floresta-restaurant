import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";

const Input = z.strictObject({ pct: z.number().min(0).max(100) });

/** The most staff may discount a counter order, in % (owners; audited). */
export const POST = adminPost({ role: "owner", input: Input }, async ({ db, input }) => {
  return must(await db.schema("api").rpc("set_staff_discount_limit_v1", { p_cafe_id: cafeId(), p_pct: input.pct }), "staff discount limit");
});

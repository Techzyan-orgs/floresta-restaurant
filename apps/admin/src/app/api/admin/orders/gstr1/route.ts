import { z } from "zod";
import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Input = z.strictObject({ from: Day, to: Day });

/** GSTR-1 summary for a period (managers): documents issued, B2B, B2C by rate, nil-rated, credit notes. */
export const GET = adminGet({ input: Input, role: "manager" }, async ({ db, input }) => {
  return must(await db.schema("api").rpc("gstr1_summary_v1", { p_cafe_id: cafeId(), p_from: input.from, p_to: input.to }), "GST summary");
});

import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { AdminError, must } from "@/lib/server/errors";

const Input = z.strictObject({ inclusive: z.boolean() });

/**
 * Owner only: whether menu prices already include GST (true) or GST is added on top
 * (false). Cafe-wide (cafe_settings.gst_inclusive, migration 0023); the database
 * refuses anyone but the owner. Applies to new orders; existing bills keep their tax.
 */
export const POST = adminPost({ role: "owner", input: Input }, async ({ db, input }) => {
  const rows = must(
    await db.from("cafe_settings").update({ gst_inclusive: input.inclusive }).eq("cafe_id", cafeId()).select("cafe_id"),
    "GST setting"
  );
  if (!rows?.length) throw new AdminError(403, "Only the owner can change how GST is charged.", "FORBIDDEN");
  return { ok: true };
});

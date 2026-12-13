import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { AdminError, must } from "@/lib/server/errors";

const Input = z.strictObject({
  gstin: z
    .string()
    .transform((v) => v.replace(/\s/g, "").toUpperCase())
    .refine((v) => /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v), "That GSTIN doesn't look right. It has 15 characters, like 19ABCDE1234F1Z5.")
    .nullable(),
});

/**
 * Owner only: the outlet's GSTIN (the database also refuses anyone else and checks the
 * format). From database 1.26.0, GST is charged only while the outlet has one.
 */
export const POST = adminPost({ role: "owner", input: Input }, async ({ db, input, branch }) => {
  const b = await branch();
  const rows = must(
    await db.from("branch_settings").update({ gstin: input.gstin, updated_at: new Date().toISOString() }).eq("cafe_id", cafeId()).eq("branch_id", b.id).select("branch_id"),
    "GSTIN"
  );
  if (!rows?.length) throw new AdminError(403, "Only the owner can change the GSTIN.", "FORBIDDEN");
  return { ok: true };
});

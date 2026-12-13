import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { AdminError, must } from "@/lib/server/errors";

const Input = z.strictObject({
  upi_vpa: z.string().regex(/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/, "The UPI ID looks wrong (example: floresta@okaxis).").nullable(),
});

/** Owner only: the outlet's UPI ID (the database also refuses anyone else). */
export const POST = adminPost({ role: "owner", input: Input }, async ({ db, input, branch }) => {
  const b = await branch();
  const rows = must(
    await db.from("branch_settings").update({ upi_vpa: input.upi_vpa, updated_at: new Date().toISOString() }).eq("cafe_id", cafeId()).eq("branch_id", b.id).select("branch_id"),
    "UPI ID"
  );
  if (!rows?.length) throw new AdminError(403, "Only the owner can change the UPI ID.", "FORBIDDEN");
  return { ok: true };
});

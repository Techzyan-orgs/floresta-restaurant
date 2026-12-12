import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { AdminError, must } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({ id: Uuid });

/** Stops WhatsApp offers for someone who asked (managers and owners). */
export const POST = adminPost({ role: "manager", input: Input }, async ({ db, input }) => {
  const rows = must(
    await db.from("whatsapp_optins").update({ status: "unsubscribed", opted_out_at: new Date().toISOString() }).eq("cafe_id", cafeId()).eq("id", input.id).select("id"),
    "unsubscribe"
  );
  if (!rows?.length) throw new AdminError(404, "Opt-in not found.", "NOT_FOUND");
  return { ok: true };
});

import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { noRowChanged } from "@/lib/server/rowChange";
import { Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({ id: Uuid, active: z.boolean() });

/** Switches an offer on or off (managers and owners). */
export const POST = adminPost({ role: "manager", input: Input }, async ({ db, input }) => {
  const rows = must(await db.from("special_offers").update({ is_active: input.active, updated_at: new Date().toISOString() }).eq("cafe_id", cafeId()).eq("id", input.id).select("id"), "offer on/off");
  if (!rows?.length) await noRowChanged(db, "special_offers", cafeId(), input.id, "offer");
  return { ok: true };
});

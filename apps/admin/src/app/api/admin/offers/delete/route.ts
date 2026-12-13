import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { noRowChanged } from "@/lib/server/rowChange";
import { Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({ id: Uuid });

/** Deletes an offer (managers and owners). Past orders keep their discount. */
export const POST = adminPost({ role: "manager", input: Input }, async ({ db, input }) => {
  const rows = must(await db.from("special_offers").delete().eq("cafe_id", cafeId()).eq("id", input.id).select("id"), "delete offer");
  if (!rows?.length) await noRowChanged(db, "special_offers", cafeId(), input.id, "offer", true);
  return { ok: true };
});

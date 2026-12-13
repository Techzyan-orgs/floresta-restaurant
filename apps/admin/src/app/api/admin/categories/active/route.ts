import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { noRowChanged } from "@/lib/server/rowChange";
import { CategoryId } from "@/lib/server/schemas";

const Input = z.strictObject({ id: CategoryId, active: z.boolean() });

/** Shows or hides a category on the website (managers and owners). */
export const POST = adminPost({ role: "manager", input: Input }, async ({ db, input }) => {
  const rows = must(await db.from("menu_categories").update({ is_active: input.active, updated_at: new Date().toISOString() }).eq("cafe_id", cafeId()).eq("id", input.id).select("id"), "category visibility");
  if (!rows?.length) await noRowChanged(db, "menu_categories", cafeId(), input.id, "category");
  return { ok: true };
});

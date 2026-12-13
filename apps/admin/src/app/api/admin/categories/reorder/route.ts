import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { tryRpc } from "@/lib/server/rpc";
import { CategoryId } from "@/lib/server/schemas";

const Input = z.strictObject({
  changes: z.array(z.strictObject({ id: CategoryId, sort_order: z.number().int().min(0).max(1_000_000) })).min(1).max(200),
});

/** New positions of the categories that moved (managers and owners): one statement in the database (api.reorder_categories_v1), else one update per category as before. */
export const POST = adminPost({ role: "manager", input: Input }, async ({ db, input }) => {
  if ((await tryRpc(db, "reorder_categories_v1", { p_cafe_id: cafeId(), p_changes: input.changes })).ok) return { ok: true };
  const results = await Promise.all(input.changes.map((c) => db.from("menu_categories").update({ sort_order: c.sort_order }).eq("cafe_id", cafeId()).eq("id", c.id)));
  for (const r of results) must(r, "reorder categories");
  return { ok: true };
});

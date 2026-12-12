import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { AdminError, must } from "@/lib/server/errors";
import { ItemId } from "@/lib/server/schemas";

const Input = z.strictObject({ itemId: ItemId });

/** Brings a removed dish back, switched off, so it can be checked before guests see it. Managers and owners. */
export const POST = adminPost({ role: "manager", input: Input }, async ({ db, input }) => {
  const rows = must(
    await db
      .from("menu_items")
      .update({ deleted_at: null, is_available: false, updated_at: new Date().toISOString() })
      .eq("cafe_id", cafeId())
      .eq("id", input.itemId)
      .select("id"),
    "restore dish"
  );
  if (!rows?.length) throw new AdminError(404, "Dish not found.", "NOT_FOUND");
  return { ok: true };
});

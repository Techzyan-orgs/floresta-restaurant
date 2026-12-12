import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { menuCategories, menuItems } from "@/lib/server/menu";

/** Menu Items page: every dish with options, categories, removed dishes, this outlet's sold-out switches. */
export const GET = adminGet({}, async ({ db, branch }) => {
  const id = cafeId();
  const b = await branch();
  const [items, categories, removed, overrides] = await Promise.all([
    menuItems(db),
    menuCategories(db),
    db.from("menu_items").select("id, name, category_id, deleted_at").eq("cafe_id", id).not("deleted_at", "is", null).order("deleted_at", { ascending: false }).limit(500),
    db.from("branch_menu_overrides").select("item_id, is_available").eq("cafe_id", id).eq("branch_id", b.id).not("is_available", "is", null),
  ]);
  return {
    items,
    categories,
    removed: must(removed, "removed dishes") ?? [],
    branchAvail: (must(overrides, "sold-out switches") ?? []) as { item_id: string; is_available: boolean }[],
  };
});

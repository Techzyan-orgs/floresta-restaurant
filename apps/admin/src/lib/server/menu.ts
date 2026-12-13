import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CategoryRow, MenuItemRow } from "@/lib/admin/types";
import { cafeId } from "./config";
import { must } from "./errors";
import { fetchAll } from "./fetchAll";

const ITEM_COLUMNS =
  "id, item_no, category_id, name, description, portion, diet, price, is_available, is_bestseller, is_chefs_pick, is_spicy, is_new, image_url, tags, sort_order, menu_item_variants(id, label, price, diet, is_available, sort_order)";

/** Every dish on the menu (not removed) with its options, in menu order. */
export async function menuItems(db: SupabaseClient): Promise<MenuItemRow[]> {
  const { rows } = await fetchAll<MenuItemRow>(
    (from, to) =>
      db
        .from("menu_items")
        .select(ITEM_COLUMNS)
        .eq("cafe_id", cafeId())
        .is("deleted_at", null)
        .order("sort_order")
        .order("name")
        .order("id")
        .range(from, to) as unknown as PromiseLike<{ data: MenuItemRow[] | null; error: unknown }>,
    20_000,
    "menu"
  );
  return rows;
}

export async function menuCategories(db: SupabaseClient, columns = "id, name, description, group_name, sort_order, is_active"): Promise<CategoryRow[]> {
  return (must(await db.from("menu_categories").select(columns).eq("cafe_id", cafeId()).order("sort_order"), "categories") ?? []) as unknown as CategoryRow[];
}

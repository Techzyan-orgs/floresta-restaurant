/**
 * Storefront menu shapes. They mirror the shared database's contract v1
 * (menu_categories, menu_items, menu_item_variants, branch_menu_overrides)
 * so the UI is the same whether data comes from Supabase or the local file.
 */

import type { Diet } from "@shared/components/ui/DietMark";

export interface MenuVariant {
  id: string;
  label: string;
  /** Rupees. Display only — the database prices the order (ADR-001 §4.6). */
  price: number;
  diet?: Diet;
  available?: boolean;
}

export type MenuBadge = "bestseller" | "new" | "chefs-pick" | "spicy";

export interface MenuItem {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  /** e.g. "8 pcs" */
  portion?: string | null;
  diet: Diet;
  /** Base price, or the lowest variant price when variants exist */
  price: number;
  variants?: MenuVariant[];
  badges?: MenuBadge[];
  available: boolean;
  imageUrl?: string;
  tags?: string[];
}

/**
 * Diets a dish is actually offered in. A dish with options (Fried Rice: Veg / Egg /
 * Chicken / Mixed / Prawn) can be both, so its card shows both marks and it appears
 * under both the "Veg only" and "Non-veg" filters. Veg first.
 */
export function dietsOf(item: Pick<MenuItem, "diet" | "variants">): Diet[] {
  const set = new Set<Diet>(item.variants?.length ? item.variants.map((v) => v.diet ?? item.diet) : [item.diet]);
  return (["veg", "nonveg"] as const).filter((d) => set.has(d));
}

export interface MenuCategory {
  id: string;
  name: string;
  description?: string;
  group?: string | null;
  /** Thumbnail on the category card (DB image_url, else the bundled photo) */
  imageUrl?: string;
}

export interface Menu {
  categories: MenuCategory[];
  items: MenuItem[];
  /** database = live menu; bundled = src/data/menu/menu.normalized.json (no database, or it could not be read) */
  source: "database" | "bundled";
}

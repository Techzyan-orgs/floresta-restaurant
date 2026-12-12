import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { isDatabaseConfigured, withDb } from "@shared/lib/server/db";
import { databaseReadFailed } from "@/lib/server/storefront";
import categoryImages from "@shared/data/menu/category-images.json";
import localMenu from "./menu.normalized.json";
import type { Menu, MenuBadge, MenuItem } from "./types";
import { MENU_TAG } from "@shared/lib/cacheTags";

/** Cache tag invalidated by the admin portal after menu edits. */
export { MENU_TAG };

interface NormalizedVariant {
  id: string;
  label: string;
  price: number;
  diet: "veg" | "nonveg" | null;
}

interface NormalizedItem {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  portion: string | null;
  diet: "veg" | "nonveg";
  price: number | string;
  is_bestseller: boolean;
  is_chefs_pick: boolean;
  is_spicy: boolean;
  is_new?: boolean;
  is_available?: boolean;
  image_url: string | null;
  tags: string[] | null;
  variants: NormalizedVariant[];
}

function toItem(i: NormalizedItem): MenuItem {
  const badges: MenuBadge[] = [];
  if (i.is_chefs_pick) badges.push("chefs-pick");
  if (i.is_bestseller) badges.push("bestseller");
  if (i.is_new) badges.push("new");
  if (i.is_spicy) badges.push("spicy");
  return {
    id: i.id,
    categoryId: i.category_id,
    name: i.name,
    description: i.description ?? "",
    portion: i.portion,
    diet: i.diet,
    price: Number(i.price),
    variants: i.variants.length
      ? i.variants.map((v) => ({ id: v.id, label: v.label, price: Number(v.price), diet: v.diet ?? undefined }))
      : undefined,
    badges,
    available: i.is_available ?? true,
    imageUrl: dishPhoto(i.image_url),
    tags: i.tags ?? [],
  };
}

/**
 * Dish photos come from the admin portal only. /images/gallery/ is the Ambiance
 * Gallery's folder: never shown as a dish photo, even if an old import linked it
 * (cleanup: Cafe_Platform_Database provisioning/floresta/04_clear_gallery_photos.sql).
 */
function dishPhoto(url: string | null): string | undefined {
  return url && !url.startsWith("/images/gallery/") ? url : undefined;
}

/** Bundled category photos (public/images/categories, Unsplash licence) unless the admin set one. */
function categoryImage(id: string, dbUrl?: string | null): string | undefined {
  if (dbUrl) return dbUrl;
  return id in categoryImages ? `/images/categories/${id}.webp` : undefined;
}

/** The menu shipped with the site (src/data/menu/menu.normalized.json). */
function fromLocalFile(): Menu {
  return {
    categories: localMenu.categories.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description ?? undefined,
      group: c.group_name,
      imageUrl: categoryImage(c.id),
    })),
    items: (localMenu.items as NormalizedItem[]).map(toItem),
    source: "bundled",
  };
}

/**
 * The live menu for the storefront: from the shared database when configured
 * (Floresta's tenant role; RLS returns only Floresta's rows), otherwise from
 * the local file. Cached; the admin portal revalidates MENU_TAG after edits.
 */
export async function getMenu(): Promise<Menu> {
  "use cache";
  cacheTag(MENU_TAG);


  if (!isDatabaseConfigured()) {
    cacheLife("minutes");
    return fromLocalFile();
  }

  try {
    const [categories, items, variants] = (await withDb((sql) => Promise.all([
      sql<{ id: string; name: string; description: string | null; group_name: string | null; image_url: string | null }[]>`
        select id, name, description, group_name, image_url from public.menu_categories
        where cafe_id = (select private.backend_cafe_id()) and is_active
        order by sort_order, name`,
      sql<(Omit<NormalizedItem, "variants"> & { sort_order: number })[]>`
        select i.id, i.category_id, i.name, i.description, i.portion, i.diet, i.price, i.is_bestseller,
               i.is_chefs_pick, i.is_spicy, i.is_new, i.image_url, i.tags,
               coalesce(o.is_available, i.is_available) as is_available, i.sort_order
        from public.menu_items i
        join public.menu_categories c on c.cafe_id = i.cafe_id and c.id = i.category_id and c.is_active
        left join public.branch_menu_overrides o
          on o.cafe_id = i.cafe_id and o.item_id = i.id
         and o.branch_id = (select id from public.branches b where b.cafe_id = i.cafe_id and b.is_default)
        where i.cafe_id = (select private.backend_cafe_id()) and i.deleted_at is null
        order by i.category_id, i.sort_order, i.name`,
      sql<(NormalizedVariant & { item_id: string; is_available: boolean })[]>`
        select item_id, id, label, price, diet, is_available from public.menu_item_variants
        where cafe_id = (select private.backend_cafe_id())
        order by item_id, sort_order`,
    ])))!;
    cacheLife("minutes");

    const byItem = new Map<string, NormalizedVariant[]>();
    const hasVariants = new Set(variants.map((v) => v.item_id));
    for (const v of variants) {
      if (!v.is_available) continue;
      byItem.set(v.item_id, [...(byItem.get(v.item_id) ?? []), v]);
    }

    return {
      categories: categories.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description ?? undefined,
        group: c.group_name,
        imageUrl: categoryImage(c.id, c.image_url),
      })),
      // A dish whose every option is sold out is shown as unavailable
      items: items.map((i) => {
        const vs = byItem.get(i.id) ?? [];
        return toItem({ ...i, is_available: i.is_available && (!hasVariants.has(i.id) || vs.length > 0), variants: vs });
      }),
      source: "database",
    };
  } catch (err) {
    // Served with ordering switched to WhatsApp (app/page.tsx), cached briefly, alerted
    await databaseReadFailed("menu", err);
    return fromLocalFile();
  }
}

#!/usr/bin/env node
/**
 * Converts Floresta's raw printed-menu transcription (apps/web/src/data/menu/menu.json)
 * into the platform's standard menu import format
 * (apps/web/src/data/menu/menu.normalized.json), used by:
 *   - the storefront as its offline fallback (no database configured), and
 *   - Cafe_Platform_Database/scripts/generate-menu-import.mjs, which turns it
 *     into the SQL that loads the menu into Supabase.
 *
 * Run:  node scripts/normalize-menu.mjs
 *
 * Floresta-specific decisions (CONFIRM WITH THE OWNER):
 *   - Corrected spellings ("normalized_name") are used for display.
 *   - Diet is inferred from the category and dish name. Egg counts as non-veg
 *     (FSSAI). Ambiguous dishes are marked non-veg, the safe side for vegetarians.
 *   - Fried rice / noodles: the printed "(Veg/Egg/Chi/Mix/Prawn)" options become
 *     5 variants priced by the menu's colour groups (marked "inferred" in the source).
 *   - No dish photos: gallery photos stay in the gallery; dishes get photos from the admin portal.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const raw = JSON.parse(readFileSync(join(root, "apps/web/src/data/menu/menu.json"), "utf8"));

/** Display names for the printed category headings */
const CATEGORY_NAMES = {
  "soup-veg-non-veg": "Soups",
  "starter-vegetable": "Veg Starters",
  "starter-chicken": "Chicken Starters",
  "starter-fish": "Fish Starters",
  "main-course-veg": "Chinese Main Course · Veg",
  "main-course-chicken": "Chinese Main Course · Chicken",
  "main-course-fish": "Chinese Main Course · Fish",
  "fried-rice": "Fried Rice",
  "gravy-noodles": "Gravy Noodles",
  "hakka-noodles": "Hakka Noodles",
  "rice-and-pulao": "Rice & Pulao",
  "indian-vegetable": "Indian Veg Curries",
  dal: "Dal",
  mocktail: "Mocktails & Coffee",
  "ice-cream": "Ice-Cream",
  chicken: "Chicken Curries",
  mutton: "Mutton Curries",
  fish: "Fish Curries",
  biriyani: "Biryani",
  "tandoor-veg": "Tandoor · Veg",
  "tandoor-chicken": "Tandoor · Chicken",
  "tandoor-fish": "Tandoor · Fish",
  "roti-and-naan": "Roti & Naan",
  "salad-raita-papad": "Salad, Raita & Papad",
  beverage: "Beverages",
};

const CATEGORY_DESCRIPTIONS = {
  "soup-veg-non-veg": "Warming Indo-Chinese soups, veg and non-veg",
  "starter-vegetable": "Crispy, saucy veg starters from the wok",
  "starter-chicken": "Fiery wok-tossed chicken starters",
  "starter-fish": "Crisp and saucy fish starters",
  "main-course-veg": "Indo-Chinese veg gravies to pair with rice or noodles",
  "main-course-chicken": "Indo-Chinese chicken gravies",
  "main-course-fish": "Indo-Chinese fish gravies",
  "fried-rice": "Choose veg, egg, chicken, mixed or prawn",
  "gravy-noodles": "Saucy noodles: choose veg, egg, chicken, mixed or prawn",
  "hakka-noodles": "Wok-tossed noodles: choose veg, egg, chicken, mixed or prawn",
  "rice-and-pulao": "Steamed rice and fragrant pulaos",
  "indian-vegetable": "North-Indian paneer and vegetable curries",
  dal: "Slow-cooked dals",
  mocktail: "Cool mocktails, coffee and lassi",
  "ice-cream": "Sweet endings",
  chicken: "Rich North-Indian and Bengali-style chicken curries",
  mutton: "Slow-cooked mutton curries",
  fish: "Bengali fish curries with katla and vetki",
  biriyani: "Fragrant Kolkata-style biryani",
  "tandoor-veg": "Smoky paneer and mushroom from the tandoor",
  "tandoor-chicken": "Kababs and tandoori chicken, fresh from the clay oven",
  "tandoor-fish": "Tandoor-grilled fish tikka kababs",
  "roti-and-naan": "Breads from the tandoor",
  "salad-raita-papad": "Fresh sides",
  beverage: "Water and soft drinks",
};

const NONVEG_CATEGORIES = new Set([
  "starter-chicken", "starter-fish", "main-course-chicken", "main-course-fish",
  "chicken", "mutton", "fish", "biriyani", "tandoor-chicken", "tandoor-fish",
]);
const NONVEG_WORDS = /\b(chicken|chi|fish|mutton|prawn|egg|mix|yakhni|kabab|keema|meat)\b/i;
const VEG_OVERRIDES = new Set(["Paneer Tikka Kabab", "Paneer Achari Tikka"]); // "kabab" but paneer

/**
 * Dish photos: none from here. public/images/gallery is for the Ambiance Gallery only;
 * dish photos are uploaded per dish in the admin portal (Supabase Storage).
 */
const PHOTOS = {};
/** Highlighted on the website (hero first, then specials). CONFIRM. */
const CHEFS_PICKS = new Set(["korean-chicken-dry", "chicken-tikka-kabab", "singapore-noodles", "chilli-chicken-dry", "floresta-special-kabab"]);
const SPICY = /\b(chilli|schezwan|szechuan|hot garlic|dragon|kung pao|65|jhal)\b/i;

const slug = (s) =>
  s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

const OPTION_LABELS = { "Veg.": "Veg", Egg: "Egg", Chi: "Chicken", Mix: "Mixed", Prawn: "Prawn" };

const categories = [];
const items = [];
const usedIds = new Set();

raw.categories.forEach((cat, ci) => {
  categories.push({
    id: cat.id,
    name: CATEGORY_NAMES[cat.id] ?? cat.normalized_title ?? cat.printed_title,
    description: CATEGORY_DESCRIPTIONS[cat.id] ?? null,
    group_name: cat.parent_category ? cat.parent_category[0] + cat.parent_category.slice(1).toLowerCase() : null,
    sort_order: ci,
  });

  cat.items.forEach((it, ii) => {
    const name = (it.normalized_name ?? it.name).trim();
    let id = slug(name);
    if (usedIds.has(id)) id = slug(`${name}-${cat.id}`);
    usedIds.add(id);

    const nameDiet = VEG_OVERRIDES.has(name)
      ? "veg"
      : NONVEG_CATEGORIES.has(cat.id) || NONVEG_WORDS.test(name) || /^manchurian soup$/i.test(name)
        ? "nonveg"
        : "veg";

    let variants = [];
    if (Array.isArray(it.price_groups_inferred) && it.options) {
      // One variant per printed option, priced by its colour group
      variants = it.options.map((opt, oi) => {
        const group = it.price_groups_inferred.find((g) => g.options.includes(opt));
        const label = OPTION_LABELS[opt] ?? opt;
        return { id: slug(label), label, price: group.price, diet: label === "Veg" ? "veg" : "nonveg", sort_order: oi };
      });
    } else if (Array.isArray(it.variants)) {
      variants = it.variants.map((v, vi) => ({ id: slug(v.label), label: v.label, price: v.price, diet: null, sort_order: vi }));
    } else if (Array.isArray(it.normalized_options ?? it.options)) {
      // Same price, flavour choice (e.g. Blossom mocktail)
      variants = (it.normalized_options ?? it.options).map((o, oi) => ({ id: slug(o), label: o, price: it.price, diet: null, sort_order: oi }));
    }

    const price = variants.length ? Math.min(...variants.map((v) => v.price)) : it.price;
    if (typeof price !== "number") throw new Error(`No price for ${name}`);
    const diet = variants.length && variants.some((v) => (v.diet ?? nameDiet) === "veg") ? "veg" : nameDiet;
    const pieces = it.pieces ?? Number((it.portion ?? "").match(/^(\d+)\s*pc/)?.[1] ?? NaN);
    const portion = Number.isFinite(pieces) ? `${pieces} ${pieces === 1 ? "pc" : "pcs"}` : it.portion && !it.variants ? it.portion : null;

    items.push({
      id,
      category_id: cat.id,
      name,
      description: null,
      portion,
      diet,
      price,
      is_bestseller: false,
      is_chefs_pick: CHEFS_PICKS.has(id),
      is_spicy: SPICY.test(name),
      image_url: PHOTOS[id] ?? null,
      tags: [],
      sort_order: ii,
      variants,
    });
  });
});

for (const id of [...Object.keys(PHOTOS), ...CHEFS_PICKS]) {
  if (!items.some((i) => i.id === id)) throw new Error(`Photo / pick refers to unknown dish id: ${id}`);
}

const out = {
  format: "cafe-platform-menu-import/v1",
  cafe_slug: "floresta",
  generated_from: "apps/web/src/data/menu/menu.json",
  categories,
  items,
};
writeFileSync(join(root, "apps/web/src/data/menu/menu.normalized.json"), JSON.stringify(out, null, 2) + "\n");
console.log(`Wrote ${categories.length} categories, ${items.length} dishes, ${items.reduce((n, i) => n + i.variants.length, 0)} variants.`);

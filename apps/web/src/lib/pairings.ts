import type { CartLine } from "@/components/cart/cartStore";
import type { MenuItem, MenuVariant } from "@/data/menu/types";

/**
 * "Complete your feast": suggestions that follow how people actually eat at an
 * Indian / Kolkata restaurant, based on what is already in the tray.
 *
 *   Biryani            → raita, a kebab (the Kolkata biryani-and-kebab habit), lime soda
 *   Kosha / curries    → lachha paratha or naan; dal → jeera rice; katla curry → steamed rice
 *   Breads / pulao     → a curry or dal to go with them
 *   Tandoor kebabs     → naan and onion salad
 *   Indo-Chinese gravy → fried rice or hakka noodles (chilli chicken + fried rice), and back
 *   Indo-Chinese meal  → hot & sour soup to start
 *   Any meal           → a drink that suits the cuisine, then ice-cream to finish
 *
 * Cuisines are never crossed (no chilli chicken next to a biryani), and a tray
 * with only veg dishes gets only veg suggestions. Dishes with options are added
 * with a sensible option (Veg for veg trays, Egg otherwise).
 */

type Course =
  | "soup" | "cn-starter" | "cn-main" | "cn-rice"
  | "in-curry" | "in-kosha" | "in-fish-bengali" | "in-dal" | "in-rice" | "bread" | "biryani" | "tandoor"
  | "side" | "drink" | "dessert";

const CATEGORY_COURSE: Record<string, Course> = {
  "soup-veg-non-veg": "soup",
  "starter-vegetable": "cn-starter",
  "starter-chicken": "cn-starter",
  "starter-fish": "cn-starter",
  "main-course-veg": "cn-main",
  "main-course-chicken": "cn-main",
  "main-course-fish": "cn-main",
  "fried-rice": "cn-rice",
  "hakka-noodles": "cn-rice",
  "gravy-noodles": "cn-rice",
  "indian-vegetable": "in-curry",
  chicken: "in-curry",
  mutton: "in-curry",
  fish: "in-curry",
  dal: "in-dal",
  "rice-and-pulao": "in-rice",
  "roti-and-naan": "bread",
  biriyani: "biryani",
  "tandoor-veg": "tandoor",
  "tandoor-chicken": "tandoor",
  "tandoor-fish": "tandoor",
  "salad-raita-papad": "side",
  mocktail: "drink",
  beverage: "drink",
  "ice-cream": "dessert",
};

const CHINESE: Course[] = ["soup", "cn-starter", "cn-main", "cn-rice"];
const INDIAN: Course[] = ["in-curry", "in-kosha", "in-fish-bengali", "in-dal", "in-rice", "bread", "biryani", "tandoor"];

function courseOf(item: MenuItem): Course | undefined {
  const c = CATEGORY_COURSE[item.categoryId];
  if (c === "in-curry" && /kasha|kosha/i.test(item.name)) return "in-kosha";
  if (c === "in-curry" && item.id === "fish-curry-katla") return "in-fish-bengali";
  return c;
}

export interface Pairing {
  item: MenuItem;
  variant?: MenuVariant;
  /** Short reason shown under the dish ("Cool raita with your Mutton Biriyani") */
  reason: string;
}

interface Want {
  ids: string[];
  /** Veg-only alternatives (used when the tray has no non-veg dish) */
  vegIds?: string[];
  reason: string;
  /** Option preference for dishes with options */
  variants?: string[];
}

export function suggestPairings(lines: CartLine[], menu: MenuItem[], max = 2): Pairing[] {
  if (!lines.length) return [];
  const byId = new Map(menu.map((i) => [i.id, i]));
  const inTray = lines.map((l) => byId.get(l.itemId)).filter((i): i is MenuItem => !!i);
  const courses = new Set(inTray.map(courseOf).filter(Boolean) as Course[]);
  const has = (...cs: Course[]) => cs.some((c) => courses.has(c));
  const first = (...cs: Course[]) => inTray.find((i) => cs.includes(courseOf(i)!))?.name ?? "your order";
  const vegOnly = lines.every((l) => l.diet === "veg");
  const chinese = CHINESE.some((c) => courses.has(c));
  const indian = INDIAN.some((c) => courses.has(c));
  const wants: Want[] = [];

  // --- Indian ---------------------------------------------------------------
  if (has("biryani")) {
    const b = first("biryani");
    if (!has("side")) wants.push({ ids: ["mixed-raita", "plain-curd", "fresh-onion-salad"], reason: `Cool raita with your ${b}` });
    if (!has("tandoor", "in-curry", "in-kosha")) {
      wants.push({ ids: ["chicken-reshmi-kabab", "chicken-tikka-kabab", "chicken-kasha"], reason: `Biryani and kebabs, the Kolkata way` });
    }
  }
  if (has("in-kosha") && !has("bread", "in-rice", "biryani")) {
    wants.push({ ids: ["lachha-paratha", "butter-naan"], reason: `Kosha tastes best with flaky paratha` });
  }
  if (has("in-fish-bengali") && !has("in-rice", "biryani")) {
    wants.push({ ids: ["steam-rice"], reason: `Fish curry and rice, the Bengali way` });
  }
  if (has("in-curry") && !has("bread", "in-rice", "biryani")) {
    wants.push({ ids: ["butter-naan", "garlic-naan", "tandoori-butter-roti"], reason: `Hot naan to mop up the ${first("in-curry")}` });
  }
  if (has("in-dal") && !has("in-rice", "biryani")) {
    wants.push({ ids: ["jeera-rice", "steam-rice"], reason: `Dal and jeera rice, a perfect pair` });
  }
  if (has("bread", "in-rice") && !has("in-curry", "in-kosha", "in-fish-bengali", "in-dal", "tandoor")) {
    wants.push({
      ids: ["chicken-butter-masala", "chicken-kasha", "dal-butter-fry"],
      vegIds: ["paneer-butter-masala", "dal-butter-fry", "kadai-paneer"],
      reason: `A rich curry for your ${first("bread", "in-rice")}`,
    });
  }
  if (has("tandoor") && !has("bread", "biryani", "in-rice")) {
    wants.push({ ids: ["butter-naan", "lachha-paratha"], reason: `Kebabs wrapped in hot naan` });
  }
  if (has("tandoor") && !has("side")) {
    wants.push({ ids: ["fresh-onion-salad", "fresh-green-salad"], reason: `Onion salad and lime with your kebabs` });
  }

  // --- Indo-Chinese ---------------------------------------------------------
  if (has("cn-main") && !has("cn-rice")) {
    wants.push({ ids: ["fried-rice", "hakka-noodles"], reason: `${first("cn-main")} with fried rice, the classic`, variants: vegOnly ? ["veg"] : ["egg", "veg"] });
  }
  if (has("cn-rice") && !has("cn-main", "cn-starter")) {
    wants.push({
      ids: ["chilli-chicken", "garlic-chicken", "chicken-manchurian"],
      vegIds: ["veg-manchurian", "chilli-paneer"],
      reason: `A saucy side for your ${first("cn-rice")}`,
    });
  }
  if (has("cn-starter") && !has("cn-main", "cn-rice")) {
    wants.push({ ids: ["fried-rice", "hakka-noodles"], reason: `Make it a meal with fried rice`, variants: vegOnly ? ["veg"] : ["egg", "veg"] });
  }
  if (chinese && !has("soup")) {
    wants.push({ ids: ["chicken-hot-and-sour-soup", "chicken-sweet-corn-soup"], vegIds: ["veg-hot-and-sour-soup", "veg-sweet-corn-soup"], reason: `Start with a hot & sour soup` });
  }

  // --- Drinks and dessert ---------------------------------------------------
  if (!has("drink") && (indian || chinese)) {
    wants.push(
      indian && !chinese
        ? { ids: has("biryani") ? ["fresh-lime-soda", "lime-soda", "soft-drink"] : ["lassi", "fresh-lime-soda"], reason: has("biryani") ? `A fizzy lime soda cuts the richness` : `Chilled lassi with Indian food` }
        : { ids: ["virgin-mojito", "fresh-lime-soda", "blue-lagoon"], reason: `Something cool with the spice` }
    );
  }
  if (!has("dessert") && (lines.length >= 2 || has("biryani", "in-curry", "in-kosha", "cn-main"))) {
    wants.push({ ids: ["ice-cream", "tutti-frutti-ice-cream"], reason: `Something sweet to finish`, variants: ["butter-scotch", "chocolate", "vanilla"] });
  }

  // Only drinks / desserts / sides so far: nothing sensible to pair yet
  const picks: Pairing[] = [];
  const used = new Set(lines.map((l) => l.itemId));
  for (const want of wants) {
    if (picks.length >= max) break;
    const ids = vegOnly && want.vegIds ? want.vegIds : want.ids;
    for (const id of ids) {
      const item = byId.get(id);
      if (!item || !item.available || used.has(id)) continue;
      const pick = pickOption(item, vegOnly, want.variants);
      if (pick === null) continue;
      picks.push({ item, variant: pick, reason: want.reason });
      used.add(id);
      break;
    }
  }
  return picks;
}

/** undefined = no options; null = no option fits (skip the dish) */
function pickOption(item: MenuItem, vegOnly: boolean, prefer: string[] = []): MenuVariant | undefined | null {
  if (!item.variants?.length) return vegOnly && item.diet !== "veg" ? null : undefined;
  const fits = item.variants.filter((v) => v.available !== false && (!vegOnly || (v.diet ?? item.diet) === "veg"));
  return prefer.map((id) => fits.find((v) => v.id === id)).find(Boolean) ?? fits[0] ?? null;
}

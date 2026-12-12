import { site } from "@shared/config/site";

const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter(Boolean));

/**
 * A gallery food photo whose caption names this dish ("Dry chilli chicken" ↔
 * "Chilli Chicken Dry"). Only for showcase spots (Chef's specials); menu cards
 * never use gallery photos.
 */
export function showcasePhoto(dishName: string): string | null {
  const dish = words(dishName);
  let best: { image: string; size: number } | null = null;
  for (const g of site.gallery) {
    if (g.category !== "food" || !g.image) continue;
    const t = words(g.title);
    if ([...t].every((w) => dish.has(w)) && (!best || t.size > best.size)) best = { image: g.image, size: t.size };
  }
  return best?.image ?? null;
}

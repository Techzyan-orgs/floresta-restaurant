import { cn } from "@shared/lib/format";

export type Diet = "veg" | "nonveg";

/** Fixed (not themed): the marks sit on a white tile, like the printed symbol. */
const VEG = "#0B8A2F";
const NONVEG = "#C62828";

/**
 * Indian food-type marks (FSSAI, as on packaging and Swiggy/Zomato menus):
 * a square outline with a filled symbol inside, always on a white tile so it
 * reads the same in light and dark mode.
 *   veg     = green square + green circle
 *   non-veg = red square + red triangle (as on Indian menus and delivery apps)
 * Drawn as one SVG so the square never stretches into an oval at small sizes.
 * Use this everywhere a diet is shown (dish cards, filters, counts, admin lists).
 */
export function DietMark({
  diet,
  size = "md",
  label,
  className,
}: {
  diet: Diet;
  size?: "sm" | "md";
  /** Accessible name; pass null when visible text next to the mark already says it. */
  label?: string | null;
  className?: string;
}) {
  const veg = diet === "veg";
  const name = label === undefined ? (veg ? "Vegetarian" : "Non-vegetarian") : label;
  return (
    <svg
      viewBox="0 0 16 16"
      role={name ? "img" : undefined}
      aria-label={name ?? undefined}
      aria-hidden={name ? undefined : true}
      className={cn("inline-block shrink-0 align-[-0.125em]", size === "md" ? "size-4" : "size-3.5", className)}
      style={{ color: veg ? VEG : NONVEG }}
    >
      <rect x="0.75" y="0.75" width="14.5" height="14.5" rx="2" fill="#FFFFFF" stroke="currentColor" strokeWidth="1.5" />
      {veg ? <circle cx="8" cy="8" r="3.75" fill="currentColor" /> : <path d="M8 3.6 12.4 11.6H3.6z" fill="currentColor" />}
    </svg>
  );
}

/** All the diets a dish comes in (e.g. Fried Rice: veg and non-veg options), as one labelled group. */
export function DietMarks({ diets, size = "md", className }: { diets: Diet[]; size?: "sm" | "md"; className?: string }) {
  if (diets.length === 1) return <DietMark diet={diets[0]} size={size} className={className} />;
  return (
    <span role="img" aria-label="Veg and non-veg options" className={cn("inline-flex shrink-0 items-center gap-1", className)}>
      {diets.map((d) => (
        <DietMark key={d} diet={d} size={size} label={null} />
      ))}
    </span>
  );
}

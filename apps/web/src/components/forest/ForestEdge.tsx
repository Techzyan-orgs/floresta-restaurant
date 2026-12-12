import { cn } from "@shared/lib/format";
import { LeafGlyph } from "./leaves";

/**
 * Foliage silhouette replacing straight section seams (DESIGN_SYSTEM §7.5).
 * Fill is `currentColor`, so give it the colour of the section it belongs to
 * (e.g. `text-surface-2`). It sits above the section's top edge. Uses `slice`
 * so leaves keep their proportions on narrow screens (the sides crop instead).
 */

const WIDTH = 1440;

/** Rounded leaf-clump bumps across the width. */
function clumps(height: number, pattern: number[]): string {
  let d = `M0 ${height}`;
  let x = 0;
  let i = 0;
  while (x < WIDTH) {
    const w = 60 + ((pattern[i % pattern.length] * 37) % 70);
    const h = height * (0.3 + (pattern[(i + 3) % pattern.length] % 6) / 14);
    const next = Math.min(WIDTH, x + w);
    d += ` C${x + w * 0.05} ${height - h * 1.15} ${next - w * 0.05} ${height - h * 1.15} ${next} ${height - h * 0.2}`;
    x = next;
    i++;
  }
  return `${d} L${WIDTH} ${height} Z`;
}

/** Pointed leaves rising out of the clumps at irregular intervals. */
function tips(height: number, pattern: number[], size: number) {
  const out: { x: number; rotate: number; size: number; kind: "ficus" | "broad" }[] = [];
  let x = 30;
  let i = 0;
  while (x < WIDTH) {
    const p = pattern[i % pattern.length];
    out.push({
      x,
      rotate: (p % 2 === 0 ? -1 : 1) * (10 + p * 4),
      size: size * (0.7 + (p % 4) * 0.12),
      kind: p % 2 === 0 ? "broad" : "ficus",
    });
    x += 70 + p * 13;
    i++;
  }
  return out;
}

const VARIANTS = {
  hedge: { height: 56, path: clumps(56, [3, 7, 1, 5, 9, 2, 6, 4, 8, 0, 5, 3]), tips: tips(56, [4, 1, 7, 2, 9, 5, 3, 8, 6], 0.34) },
  treeline: { height: 120, path: clumps(120, [8, 2, 9, 4, 6, 1, 7, 3, 9, 5, 2, 8]), tips: tips(120, [6, 2, 8, 3, 5, 9, 1, 7, 4], 0.6) },
} as const;

export function ForestEdge({ variant = "hedge", className }: { variant?: "hedge" | "treeline"; className?: string }) {
  const v = VARIANTS[variant];
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${v.height}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-x-0 bottom-full w-full",
        variant === "hedge" ? "h-8 md:h-12" : "h-16 md:h-24",
        className
      )}
    >
      <path d={v.path} fill="currentColor" />
      {v.tips.map((t, i) => (
        <LeafGlyph key={i} kind={t.kind} veins={false} x={t.x} y={v.height * 0.72} rotate={t.rotate} size={t.size} />
      ))}
    </svg>
  );
}

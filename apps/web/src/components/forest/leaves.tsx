/**
 * Foliage primitives for the forest ambience layer (DESIGN_SYSTEM §7.5).
 * Pure SVG <g> fragments: render them inside an <svg>. Colour comes from
 * `currentColor` on the wrapping element, so callers set it with
 * forest-* classes. Everything here is decorative.
 */

export type LeafKind = "ficus" | "broad" | "ivy" | "monstera";

/** Leaf outlines drawn pointing up: stem base at (0,0), tip at (0,-100). */
const LEAF_PATHS: Record<LeafKind, string> = {
  ficus: "M0 0C-30-22-33-72 0-100C33-72 30-22 0 0Z",
  broad: "M0 0C-46-18-48-82 0-100C48-82 46-18 0 0Z",
  ivy: "M0 0C-12-8-42-18-40-46C-38-62-22-61-15-66C-11-90 11-90 15-66C22-61 38-62 40-46C42-18 12-8 0 0Z",
  // Monstera: heart shape with the characteristic "windows" cut out (even-odd fill)
  monstera:
    "M0 0C-62-8-74-88-12-106C-4-102 4-102 12-106C74-88 62-8 0 0Z" +
    "M-30-40a9 5 30 1 0 1 0ZM-36-66a8 4 40 1 0 1 0ZM30-40a9 5-30 1 0 1 0ZM36-66a8 4-40 1 0 1 0ZM-16-84a6 3 60 1 0 1 0ZM16-84a6 3-60 1 0 1 0Z",
};

/** Rounds drawing coordinates: sub-pixel precision only bloats the page's HTML */
const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

export function LeafGlyph({
  kind = "ficus",
  x = 0,
  y = 0,
  size = 1,
  rotate = 0,
  veins = true,
  opacity,
  className,
}: {
  kind?: LeafKind;
  x?: number;
  y?: number;
  /** 1 = 100 units tall */
  size?: number;
  rotate?: number;
  veins?: boolean;
  /** Per-leaf tonal variation for depth (0–1) */
  opacity?: number;
  className?: string;
}) {
  return (
    <g transform={`translate(${r1(x)} ${r1(y)}) rotate(${r1(rotate)}) scale(${r2(size)})`} opacity={opacity === undefined ? undefined : r2(opacity)} className={className}>
      <path d={LEAF_PATHS[kind]} fill="currentColor" fillRule="evenodd" />
      {veins && kind !== "monstera" && (
        <path d="M0-2V-90" stroke="rgb(0 0 0 / 0.16)" strokeWidth={2.2} fill="none" />
      )}
    </g>
  );
}

interface Point {
  x: number;
  y: number;
}

/** Point and tangent angle (degrees) on a quadratic Bézier at t. */
function onCurve(p0: Point, c: Point, p1: Point, t: number) {
  const mt = 1 - t;
  const x = mt * mt * p0.x + 2 * mt * t * c.x + t * t * p1.x;
  const y = mt * mt * p0.y + 2 * mt * t * c.y + t * t * p1.y;
  const dx = 2 * mt * (c.x - p0.x) + 2 * t * (p1.x - c.x);
  const dy = 2 * mt * (c.y - p0.y) + 2 * t * (p1.y - c.y);
  return { x, y, angle: (Math.atan2(dy, dx) * 180) / Math.PI };
}

/**
 * A branch with leaves alternating along a curved stem. Leaves shrink toward
 * the tip. Deterministic, so server and client render identical markup.
 */
export function Branch({
  from,
  control,
  to,
  leaves = 7,
  kind = "ficus",
  size = 0.5,
  spread = 55,
  stem = true,
  className,
}: {
  from: Point;
  control: Point;
  to: Point;
  leaves?: number;
  kind?: LeafKind;
  size?: number;
  /** Angle between stem and leaf, degrees */
  spread?: number;
  stem?: boolean;
  className?: string;
}) {
  const items = Array.from({ length: leaves }, (_, i) => {
    const t = (i + 1) / (leaves + 1);
    const p = onCurve(from, control, to, t);
    const side = i % 2 === 0 ? 1 : -1;
    // Leaf glyphs point "up" (-90°); align with the stem direction, then splay to one side
    const rotate = p.angle + 90 + side * spread;
    const scale = size * (1.15 - t * 0.55);
    return { ...p, rotate, scale, key: i };
  });
  // The tip leaf continues the stem direction
  const tip = onCurve(from, control, to, 1);

  return (
    <g className={className}>
      {stem && (
        <path
          d={`M${r1(from.x)} ${r1(from.y)}Q${r1(control.x)} ${r1(control.y)} ${r1(to.x)} ${r1(to.y)}`}
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          fill="none"
        />
      )}
      {items.map((l) => (
        <LeafGlyph key={l.key} kind={kind} x={l.x} y={l.y} rotate={l.rotate} size={l.scale} opacity={0.84 + (l.key % 3) * 0.08} />
      ))}
      <LeafGlyph kind={kind} x={tip.x} y={tip.y} rotate={tip.angle + 90} size={size * 0.55} />
    </g>
  );
}

/**
 * One hanging trailing branch: a slender, gently wavy stem from (x,0) down
 * `length`, with the same pointed, veined leaves used inside the forest
 * window, drooping outward at alternating angles. Tonal variation per leaf
 * gives depth so it reads as foliage, not a cut-out prop.
 */
export function VineStrand({ x, length, leaves = 7, size = 0.27 }: { x: number; length: number; leaves?: number; size?: number }) {
  const amp = 8;
  const d = `M${r1(x)} 0C${r1(x + amp)} ${r1(length * 0.3)} ${r1(x - amp)} ${r1(length * 0.6)} ${r1(x + amp / 2)} ${r1(length)}`;
  return (
    <g>
      <path d={d} stroke="currentColor" strokeWidth={1.2} strokeOpacity={0.8} fill="none" strokeLinecap="round" />
      {Array.from({ length: leaves }, (_, i) => {
        const t = (i + 1) / (leaves + 0.6);
        const side = i % 2 === 0 ? 1 : -1;
        const wobble = Math.sin(t * Math.PI * 2) * amp * 0.6;
        const angle = 180 + side * (38 + (i % 3) * 9);
        return (
          <LeafGlyph
            key={i}
            kind={i % 3 === 1 ? "broad" : "ficus"}
            x={x + wobble}
            y={t * length}
            rotate={angle}
            size={size * (0.8 + 0.3 * Math.sin(i * 1.7) ** 2) * (1.05 - t * 0.25)}
            opacity={0.78 + (i % 3) * 0.11}
          />
        );
      })}
      <LeafGlyph kind="ficus" x={x + amp / 2} y={length} rotate={180} size={size * 0.8} opacity={0.9} />
    </g>
  );
}

/** Single leaf as a standalone 24px icon-sized SVG (ornaments, falling leaves). */
export function LeafIcon({ kind = "ficus", className }: { kind?: LeafKind; className?: string }) {
  return (
    <svg viewBox="-55 -110 110 120" className={className} aria-hidden>
      <LeafGlyph kind={kind} veins={kind !== "monstera"} />
    </svg>
  );
}

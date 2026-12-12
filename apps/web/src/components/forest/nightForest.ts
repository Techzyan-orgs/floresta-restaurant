/**
 * The forest silhouette along the bottom of the footer's night sky, as a
 * standalone SVG document. Served once as /night-forest.svg (a static route,
 * cached by browsers and CDNs) instead of ~95 KB of path data inlined into
 * every page's HTML and RSC payload. Deterministic: the same drawing every build.
 */

/**
 * The drawing is wide (3200 units) and scaled by the footer's height, so tree
 * tops are never cut off; on narrower screens only the outer trees are out of view.
 */
const W = 3200;

/** Small repeatable "random" numbers in [0, 1) */
const rand = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const H = 340; // treeline drawing height (viewBox units)

/** A pine: a trunk under 4–5 stacked, drooping tiers that narrow to a point. */
function pine(cx: number, h: number, w: number): string {
  const base = H;
  const trunkW = Math.max(3, w * 0.09);
  let d = `M${cx - trunkW / 2} ${base} L${cx - trunkW / 2} ${base - h * 0.16} L${cx + trunkW / 2} ${base - h * 0.16} L${cx + trunkW / 2} ${base} Z`;
  const tiers = h > 220 ? 7 : h > 150 ? 6 : 5;
  const crownBottom = base - h * 0.12;
  const tierH = (h * 0.88) / (tiers * 0.72 + 0.28);
  for (let t = 0; t < tiers; t++) {
    const bottom = crownBottom - t * tierH * 0.72;
    const top = bottom - tierH;
    const half = (w / 2) * (1 - t / (tiers + 0.6));
    // Drooping branch tips: the tier's lower edge curves up toward the trunk
    d += ` M${cx} ${top} L${cx + half * 0.55} ${bottom - tierH * 0.42} L${cx + half * 0.42} ${bottom - tierH * 0.4}`;
    d += ` L${cx + half} ${bottom} Q${cx + half * 0.5} ${bottom - tierH * 0.16} ${cx} ${bottom - tierH * 0.08}`;
    d += ` Q${cx - half * 0.5} ${bottom - tierH * 0.16} ${cx - half} ${bottom}`;
    d += ` L${cx - half * 0.42} ${bottom - tierH * 0.4} L${cx - half * 0.55} ${bottom - tierH * 0.42} Z`;
  }
  return d;
}

/** A broadleaf tree: trunk with two limbs and a crown of overlapping round clumps. */
function broadleaf(cx: number, h: number, w: number, seed: number) {
  const base = H;
  const trunkW = Math.max(4, w * 0.1);
  const crownY = base - h * 0.62;
  const trunk =
    `M${cx - trunkW / 2} ${base} L${cx - trunkW * 0.35} ${crownY} L${cx - w * 0.2} ${crownY - h * 0.08} L${cx - trunkW * 0.1} ${crownY + h * 0.02}` +
    ` L${cx + w * 0.18} ${crownY - h * 0.1} L${cx + trunkW * 0.35} ${crownY} L${cx + trunkW / 2} ${base} Z`;
  const r = w * 0.27;
  const clumps: [number, number, number][] = [
    [cx, crownY - h * 0.2, r * 1.15],
    [cx - w * 0.26, crownY - h * 0.02, r * 0.95],
    [cx + w * 0.26, crownY - h * 0.04, r * (0.9 + rand(seed, 5) * 0.2)],
    [cx - w * 0.12, crownY - h * 0.28, r * 0.85],
    [cx + w * 0.14, crownY - h * 0.27, r * 0.9],
    [cx, crownY + h * 0.02, r * 0.9],
  ];
  return { trunk, clumps };
}

type Tree = { kind: "pine"; d: string } | { kind: "broad"; trunk: string; clumps: [number, number, number][] };

/** Rounds every number in path data to 1 decimal (the raw maths produces 13-digit floats). */
const tidy = (d: string) => d.replace(/-?\d+\.\d+/g,(m) => String(Math.round(Number(m) * 10) / 10));
const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

/**
 * A whole tree row as ONE path (pines, trunks and crown clumps; solid fill, so
 * overlaps merge into one silhouette). Computed once at module load.
 */
function layerPath(trees: Tree[]): string {
  return tidy(
    trees.map((t) => (t.kind === "pine" ? t.d : t.trunk + t.clumps.map(([cx, cy, r]) => circle(cx, cy, r)).join(""))).join("") +
      `M0 ${H - 6}h${W}v6h-${W}Z`
  );
}

/** One layer of separate trees, mostly pines with a few broadleaf trees. */
function layer(salt: number, minH: number, maxH: number, gap: number): Tree[] {
  const out: Tree[] = [];
  let x = -10 + rand(0, salt) * gap;
  let i = 1;
  while (x < W + 40) {
    const h = minH + rand(i, salt) * (maxH - minH);
    if (rand(i + 50, salt) < 0.68) {
      const w = h * (0.38 + rand(i + 9, salt) * 0.12);
      out.push({ kind: "pine", d: pine(x, h, w) });
      x += w * 0.55 + rand(i + 3, salt) * gap;
    } else {
      // Round-crowned trees stay smaller than the pines around them
      const bh = h * 0.72;
      const w = bh * (0.5 + rand(i + 9, salt) * 0.1);
      out.push({ kind: "broad", ...broadleaf(x, bh, w, i + salt) });
      x += w * 0.75 + rand(i + 3, salt) * gap;
    }
    i++;
  }
  return out;
}

// Three depths: tall misty trees far away, then two nearer, darker rows

/** The complete SVG: three tree rows (far, misty → near, darkest) with mist between. */
export function nightForestSvg(): string {
  const far = layerPath(layer(3, 190, 320, 26));
  const mid = layerPath(layer(5, 140, 250, 40));
  const near = layerPath(layer(7, 95, 180, 70));
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice">` +
    `<defs><linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fc7b5" stop-opacity="0"/><stop offset="1" stop-color="#9fc7b5" stop-opacity="0.07"/></linearGradient></defs>` +
    `<path d="${far}" fill="#13271f"/>` +
    `<rect x="0" y="${H * 0.45}" width="${W}" height="${H * 0.55}" fill="url(#m)"/>` +
    `<path d="${mid}" fill="#0b1915"/>` +
    `<path d="${near}" fill="#050c0a"/>` +
    `</svg>`
  );
}

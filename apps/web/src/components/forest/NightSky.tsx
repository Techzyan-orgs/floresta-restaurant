import { cn } from "@shared/lib/format";

/**
 * Night sky behind the footer: a navy-to-horizon gradient, a faint Milky Way,
 * stars thinning toward the horizon, and three rows of forest silhouettes
 * (misty far trees, darker nearer ones) along the bottom. Pure SVG +
 * CSS, deterministic (no random values, so server and client render the same).
 */

/** Small repeatable "random" numbers in [0, 1) */
const rand = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Stars: denser and brighter high up, thinning toward the horizon, with a few
 * warm and blue-white ones. [x %, y %, size px, opacity, colour, twinkles?]
 */
const STAR_COLOURS = ["#ffffff", "#ffffff", "#ffffff", "#fff1d6", "#dbe7ff"];
const STARS: [number, number, number, number, string, boolean][] = Array.from({ length: 120 }, (_, i) => {
  const y = 1 + Math.pow(rand(i, 12), 1.5) * 62;
  const big = rand(i, 13);
  return [
    Math.round(rand(i, 11) * 1000) / 10,
    Math.round(y * 10) / 10,
    big > 0.94 ? 2 : big > 0.7 ? 1.5 : 1,
    Math.round((0.85 - (y / 62) * 0.45) * (0.45 + rand(i, 15) * 0.55) * 100) / 100,
    STAR_COLOURS[Math.floor(rand(i, 16) * STAR_COLOURS.length)],
    rand(i, 14) < 0.14,
  ];
});

export function NightSky({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      {/* Sky: near-black navy overhead, lifting to a faint blue-green at the horizon */}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#04070d_0%,#060c14_30%,#0a1619_62%,#122822_88%,#15302a_100%)]" />
      {/* Milky Way: a faint diagonal haze */}
      <div className="absolute -left-1/4 top-[4%] h-[38%] w-[150%] -rotate-[9deg] bg-[radial-gradient(ellipse_50%_50%_at_50%_50%,rgba(190,205,240,0.07),rgba(190,205,240,0.025)_45%,transparent_72%)] blur-md" />
      {/* Glow on the horizon behind the trees */}
      <div className="absolute inset-x-0 bottom-0 h-[55%] bg-[radial-gradient(ellipse_70%_60%_at_50%_100%,rgba(140,190,170,0.10),transparent_75%)]" />

      {/* Stars */}
      {STARS.map(([x, y, size, opacity, colour, twinkle], i) => (
        <span
          key={i}
          className={cn("absolute rounded-full", twinkle && "motion-safe:animate-twinkle")}
          style={{
            left: `${x}%`,
            top: `${y}%`,
            width: size,
            height: size,
            background: colour,
            opacity,
            boxShadow: size >= 2 ? `0 0 4px 1px ${colour}55` : undefined,
            animationDelay: twinkle ? `${(i % 9) * 0.55}s` : undefined,
          }}
        />
      ))}

      {/* Forest: far misty row, a darker middle row, the darkest row in front (static file: components/forest/nightForest.ts) */}
      {/* eslint-disable-next-line @next/next/no-img-element -- a decorative static SVG, nothing to optimise */}
      <img src="/night-forest.svg" alt="" width={3200} height={340} loading="lazy" decoding="async" className="absolute inset-x-0 bottom-0 h-52 w-full object-cover object-bottom sm:h-72" />
    </div>
  );
}

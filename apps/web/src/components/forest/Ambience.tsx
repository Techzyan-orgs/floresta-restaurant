import type { CSSProperties } from "react";
import { cn } from "@shared/lib/format";
import { Branch, LeafIcon, VineStrand } from "./leaves";

/**
 * Ambient forest pieces (DESIGN_SYSTEM §7.5). All decorative: aria-hidden,
 * pointer-events-none, motion only under `motion-safe`.
 */

/** Hanging vine strands that sway from their top edge. `x` is measured in `baseWidth` units across the container. */
export function Vines({
  className,
  strands,
  baseWidth = 1440,
}: {
  className?: string;
  strands: { x: number; length: number; delay: number }[];
  baseWidth?: number;
}) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-x-0 top-0", className)}>
      {strands.map((s, i) => (
        <svg
          key={i}
          viewBox={`${s.x - 45} 0 90 ${s.length + 30}`}
          className="absolute top-0 origin-top text-forest-600 motion-safe:animate-sway dark:text-forest-800"
          style={{ left: `calc(${(s.x / baseWidth) * 100}% - 45px)`, width: 90, height: s.length + 30, animationDelay: `${s.delay}s` } as CSSProperties}
        >
          <VineStrand x={s.x} length={s.length} leaves={Math.round(s.length / 30)} />
        </svg>
      ))}
    </div>
  );
}

/** Deterministic firefly positions (percent of the container). */
const FIREFLIES = [
  [8, 22, 0], [14, 64, 1.1], [22, 38, 2.3], [31, 78, 0.6], [38, 18, 1.8], [47, 56, 2.9],
  [55, 30, 0.3], [62, 72, 1.4], [70, 44, 2.6], [78, 16, 0.9], [84, 60, 2.0], [92, 34, 1.2],
] as const;

/** Twinkling fireflies. `nightOnly` hides them in the light theme. */
export function Fireflies({ count = 12, nightOnly = true, className }: { count?: number; nightOnly?: boolean; className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0", nightOnly && "hidden dark:block", className)}>
      {FIREFLIES.slice(0, count).map(([x, y, delay], i) => (
        <span
          key={i}
          className="firefly absolute opacity-0 motion-safe:animate-twinkle motion-reduce:opacity-60"
          style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${delay}s` }}
        />
      ))}
    </div>
  );
}

/** A few leaves drifting down the sides of a section. */
export function FallingLeaves({ className }: { className?: string }) {
  const leaves = [
    { left: "6%", delay: 0, duration: 22, kind: "ficus" as const, size: "size-5" },
    { left: "88%", delay: 7, duration: 26, kind: "ivy" as const, size: "size-4" },
    { left: "72%", delay: 14, duration: 20, kind: "broad" as const, size: "size-6" },
  ];
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden", className)}>
      {leaves.map((l, i) => (
        <span
          key={i}
          className="absolute -top-8 text-forest-400/70 opacity-0 motion-safe:animate-leaf-fall dark:text-forest-600/70"
          style={{ left: l.left, animationDelay: `${l.delay}s`, animationDuration: `${l.duration}s` }}
        >
          <LeafIcon kind={l.kind} className={l.size} />
        </span>
      ))}
    </div>
  );
}

/** Soft pools of light drifting across the background (day) / moonlit haze (night). */
export function DappledLight({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <div className="absolute -top-24 left-1/4 size-96 rounded-full bg-honey-100/60 blur-3xl motion-safe:animate-drift dark:bg-forest-700/20" />
      <div className="absolute bottom-0 right-0 size-96 rounded-full bg-forest-200/40 blur-3xl motion-safe:animate-drift dark:bg-forest-800/30" style={{ animationDelay: "-9s" }} />
      <div className="absolute left-0 top-1/2 size-72 rounded-full bg-clay-100/40 blur-3xl motion-safe:animate-drift dark:bg-clay-950/30" style={{ animationDelay: "-4s" }} />
    </div>
  );
}

/** Ferns and leafy fronds rising from a bottom corner. Mirror with `flip`. */
export function GroundFoliage({ flip = false, className }: { flip?: boolean; className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none", className)}>
      <svg viewBox="0 0 320 240" className={cn("h-auto w-full", flip && "-scale-x-100")} overflow="visible">
        <g className="text-forest-300/70 dark:text-forest-900">
          <Branch from={{ x: 150, y: 250 }} control={{ x: 170, y: 120 }} to={{ x: 250, y: 40 }} leaves={10} kind="ficus" size={0.36} spread={62} />
          <Branch from={{ x: 60, y: 250 }} control={{ x: 40, y: 140 }} to={{ x: 90, y: 30 }} leaves={10} kind="broad" size={0.34} spread={60} />
        </g>
        <g className="text-forest-500 dark:text-forest-800">
          <Branch from={{ x: 10, y: 250 }} control={{ x: 30, y: 150 }} to={{ x: 150, y: 90 }} leaves={9} kind="ficus" size={0.4} spread={65} />
          <Branch from={{ x: 100, y: 250 }} control={{ x: 120, y: 170 }} to={{ x: 210, y: 140 }} leaves={7} kind="broad" size={0.36} spread={58} />
        </g>
        <g className="text-forest-700 dark:text-forest-700">
          <Branch from={{ x: -10, y: 250 }} control={{ x: -5, y: 190 }} to={{ x: 60, y: 130 }} leaves={6} kind="broad" size={0.42} spread={55} />
        </g>
      </svg>
    </div>
  );
}

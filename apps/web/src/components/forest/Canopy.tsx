import { cn } from "@shared/lib/format";
import { Branch, LeafGlyph } from "./leaves";

/**
 * One overhanging canopy cluster (DESIGN_SYSTEM §7.5): three depth layers of
 * branches reaching in from the top-left corner. Mirror it with `flip` for the
 * right side. Wrapped for scroll parallax; the SVG itself carries the flip.
 */
export function CanopyCluster({ flip = false, className }: { flip?: boolean; className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none parallax-canopy", className)}>
      <svg viewBox="0 0 520 380" className={cn("h-auto w-full", flip && "-scale-x-100")} overflow="visible">
        {/* Back layer: light by day, darkest by night */}
        <g className="text-forest-200 dark:text-forest-900">
          <Branch from={{ x: -40, y: 40 }} control={{ x: 200, y: 10 }} to={{ x: 470, y: 120 }} leaves={10} kind="broad" size={0.62} />
          <Branch from={{ x: -30, y: 150 }} control={{ x: 120, y: 120 }} to={{ x: 280, y: 250 }} leaves={6} kind="ficus" size={0.5} />
        </g>
        {/* Middle layer */}
        <g className="text-forest-400/80 dark:text-forest-800">
          <Branch from={{ x: -20, y: -10 }} control={{ x: 170, y: 60 }} to={{ x: 360, y: 60 }} leaves={8} kind="ficus" size={0.58} />
          <Branch from={{ x: -40, y: 90 }} control={{ x: 60, y: 170 }} to={{ x: 150, y: 330 }} leaves={7} kind="ficus" size={0.42} spread={50} />
          <LeafGlyph kind="monstera" x={40} y={-20} rotate={150} size={1.25} />
        </g>
        {/* Front layer: richest green */}
        <g className="text-forest-600 dark:text-forest-700">
          <Branch from={{ x: -30, y: 10 }} control={{ x: 90, y: 30 }} to={{ x: 230, y: 130 }} leaves={6} kind="broad" size={0.55} />
          <LeafGlyph kind="monstera" x={-10} y={60} rotate={125} size={0.95} />
          <LeafGlyph kind="ficus" x={150} y={-4} rotate={160} size={0.7} />
        </g>
      </svg>
    </div>
  );
}

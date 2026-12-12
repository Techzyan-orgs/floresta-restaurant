import { cn } from "@shared/lib/format";

/**
 * Fern / leaf line-art motif (DESIGN_SYSTEM §7.3). Decorative only: inherits
 * `currentColor`, so callers set colour + opacity with raw palette classes.
 */
export function LeafArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 160"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={cn("pointer-events-none", className)}
    >
      <path d="M60 156C60 118 57 78 63 8" />
      {[
        { y: 30, s: 1 },
        { y: 52, s: -1 },
        { y: 74, s: 1 },
        { y: 96, s: -1 },
        { y: 118, s: 1 },
      ].map(({ y, s }) => {
        const tipX = 60 + s * 44;
        const midX = 60 + s * 24;
        return (
          <g key={y}>
            <path d={`M61 ${y}C${midX} ${y - 16} ${tipX} ${y - 14} ${tipX} ${y - 4}C${midX + s * 6} ${y + 6} ${70 - s * 4} ${y + 6} 61 ${y}Z`} />
            <path d={`M61 ${y}C${midX} ${y - 6} ${tipX - s * 10} ${y - 6} ${tipX} ${y - 4}`} />
            <path d={`M59 ${y + 10}C${60 - s * 22} ${y - 4} ${60 - s * 38} ${y} ${60 - s * 40} ${y + 8}C${60 - s * 26} ${y + 18} ${60 - s * 10} ${y + 16} 59 ${y + 10}Z`} />
          </g>
        );
      })}
    </svg>
  );
}

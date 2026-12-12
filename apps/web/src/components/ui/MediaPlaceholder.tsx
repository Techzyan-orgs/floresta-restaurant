import { cn } from "@shared/lib/format";
import { LeafArt } from "./LeafArt";

/**
 * Stand-in for a missing photo (DESIGN_SYSTEM §7.2): never a broken image or
 * a grey box. Replace with next/image once real photography exists.
 */
export function MediaPlaceholder({
  label,
  className,
  tone = "plain",
}: {
  label?: string;
  className?: string;
  tone?: "plain" | "forest" | "clay";
}) {
  const bg =
    tone === "forest"
      ? "bg-gradient-to-br from-forest-100 to-forest-200 dark:from-forest-900 dark:to-forest-950"
      : tone === "clay"
        ? "bg-gradient-to-br from-clay-50 to-clay-100 dark:from-clay-950 dark:to-forest-950"
        : "bg-surface-2";
  return (
    <div className={cn("relative flex items-center justify-center overflow-hidden", bg, className)}>
      <LeafArt className="h-3/5 text-forest-500/30 dark:text-forest-300/20" />
      {label && (
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-deep/70 to-transparent px-4 pb-3 pt-8 text-sm font-medium text-on-deep">
          {label}
        </span>
      )}
    </div>
  );
}

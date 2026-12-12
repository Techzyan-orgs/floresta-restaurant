import Image from "next/image";
import { site } from "@shared/config/site";
import { cn } from "@shared/lib/format";
import logo from "@shared/assets/floresta-logo.png";

/**
 * The official Floresta logo (gold on brown badge). Used in the site header/footer,
 * legal pages and the admin sign-in screens. `onDeep` is kept for callers on dark
 * surfaces; the badge carries its own background so it reads on both.
 */
export function Logo({ onDeep = false, className }: { onDeep?: boolean; className?: string }) {
  return (
    <Image
      src={logo}
      alt={site.name}
      sizes="160px"
      priority
      // `cn` only joins, so the default height applies only when the caller gives none
      className={cn("w-auto rounded-lg", onDeep && "ring-1 ring-white/15", className?.includes("h-") ? className : cn("h-12", className))}
    />
  );
}

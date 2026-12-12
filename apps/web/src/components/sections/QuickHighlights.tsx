import { Briefcase, Coffee, Flame, Leaf, PartyPopper, Trees, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { site } from "@shared/config/site";
import { ForestEdge } from "@/components/forest/ForestEdge";

const icons: Record<string, LucideIcon> = {
  coffee: Coffee,
  utensils: UtensilsCrossed,
  trees: Trees,
  flame: Flame,
  party: PartyPopper,
  briefcase: Briefcase,
};

/** Mirrors Spicy Garden's QuickHighlights: overline + title, 4 USP cards with highlight chip. */
export function QuickHighlights() {
  return (
    <section className="relative border-y border-line/60 bg-surface-2 py-12">
      <ForestEdge className="text-surface-2" />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <p className="text-overline text-brand-text">Why guests love {site.name}</p>
          <h2 className="mt-1 font-display text-2xl font-bold text-ink sm:text-3xl">
            The jungle-vibe cafe that makes Kolkata feel like a forest
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {site.highlights.map((usp) => {
            const Icon = icons[usp.icon] ?? Leaf;
            return (
              <div
                key={usp.title}
                className="group relative rounded-2xl border border-line bg-surface p-5 shadow-card transition duration-300 hover:border-brand/40 hover:shadow-raised"
              >
                <div className="leaf-shape mb-3 flex size-11 items-center justify-center bg-brand-soft text-brand-soft-ink transition group-hover:scale-110">
                  <Icon className="size-5" aria-hidden />
                </div>
                <span className="mb-2 inline-block rounded-full bg-honey-chip px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-honey-chip-ink">
                  {usp.highlight}
                </span>
                <h3 className="mb-1.5 font-display text-base font-bold text-ink">{usp.title}</h3>
                <p className="text-sm leading-relaxed text-ink-muted">{usp.text}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

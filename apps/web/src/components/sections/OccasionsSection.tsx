import { Briefcase, Cake, Calendar, Check, Heart, PartyPopper, Phone, type LucideIcon } from "lucide-react";
import Image from "next/image";
import { site } from "@shared/config/site";
import { BookButton } from "@/components/booking/BookButton";
import { Fireflies } from "@/components/forest/Ambience";
import { ForestEdge } from "@/components/forest/ForestEdge";
import { LeafIcon } from "@/components/forest/leaves";

const icons: Record<string, LucideIcon> = { cake: Cake, heart: Heart, party: PartyPopper, briefcase: Briefcase };

/**
 * Mirrors Spicy Garden's OccasionsSection (DESIGN_SYSTEM §2.3): dark banner
 * with badge, tagline, copy, two CTAs and a portrait card; then four occasion
 * cards with benefits and "Book for …".
 */
export function OccasionsSection() {
  return (
    <section id="occasions" className="relative scroll-mt-20 border-t border-line/60 bg-canvas py-20">
      <ForestEdge className="text-canvas" />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Banner */}
        <div className="relative mb-14 overflow-hidden rounded-3xl border border-forest-700/40 bg-gradient-to-br from-forest-800 via-forest-950 to-black p-8 text-white shadow-overlay sm:p-12 lg:p-16">
          <Fireflies nightOnly={false} count={10} />
          <LeafIcon kind="monstera" className="pointer-events-none absolute -bottom-10 -left-8 size-44 rotate-12 text-forest-700/50" />
          <LeafIcon kind="broad" className="pointer-events-none absolute -right-6 -top-8 size-32 -rotate-45 text-forest-700/50" />

          <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <span className="inline-block rounded-full bg-honey-300 px-3 py-1 text-xs font-bold uppercase tracking-widest text-forest-950 shadow-card">
                Party &amp; event celebrations
              </span>
              <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">{site.celebrationTagline}</h2>
              <p className="max-w-2xl text-sm leading-relaxed text-white/80 sm:text-base">
                We host <strong>all occasions</strong>: birthday parties, anniversaries, kitty parties and team evenings. Fairy lights,
                leafy canopies and a delicious menu made for sharing, so your day feels like an escape into the jungle. Kolkata&apos;s favourite forest-themed party venue.
              </p>
              <div className="flex flex-wrap gap-4 pt-2">
                <BookButton
                  occasion="Birthday parties"
                  className="flex items-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-bold text-on-accent shadow-raised transition hover:bg-accent-hover active:scale-95"
                >
                  <Calendar className="size-4" aria-hidden /> Book your celebration with us
                </BookButton>
                <a
                  href={`tel:${site.contact.phoneE164}`}
                  className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/15 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/25"
                >
                  <Phone className="size-4 text-honey-300" aria-hidden /> Direct hotline: {site.contact.phoneDisplay}
                </a>
              </div>
            </div>

            {/* Portrait card: a real table at Floresta (site.photos.occasions) */}
            <div className="lg:col-span-5">
              <BookButton
                occasion="Party celebration"
                className="group relative block aspect-4/3 w-full overflow-hidden rounded-2xl border-2 border-honey-300/50 text-left shadow-overlay lg:aspect-5/4"
              >
                <Image src={site.photos.occasions.src} alt={site.photos.occasions.alt} fill sizes="(min-width: 1024px) 520px, 92vw" className="object-cover transition duration-700 motion-safe:group-hover:scale-105" />
                <span className="absolute inset-0 flex items-end bg-gradient-to-t from-black/75 via-transparent to-transparent p-4 sm:p-5">
                  <span className="text-sm font-bold text-honey-300">Celebrate under the canopy →</span>
                </span>
              </BookButton>
            </div>
          </div>
        </div>

        {/* Occasion cards */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {site.occasions.map((occ) => {
            const Icon = icons[occ.icon] ?? PartyPopper;
            return (
              <div
                key={occ.id}
                className="flex flex-col justify-between rounded-3xl border border-line bg-surface p-6 shadow-card transition duration-300 hover:border-brand/40 hover:shadow-raised"
              >
                <div>
                  <div className="leaf-shape mb-4 flex size-12 items-center justify-center bg-brand-soft text-brand-soft-ink">
                    <Icon className="size-6" aria-hidden />
                  </div>
                  <h3 className="font-display text-lg font-bold text-ink">{occ.title}</h3>
                  <p className="mb-2 mt-0.5 text-sm font-semibold text-brand-text">{occ.subtitle}</p>
                  <p className="mb-4 text-sm leading-relaxed text-ink-muted">{occ.description}</p>
                  <ul className="mb-6 space-y-1.5 text-sm text-ink-muted">
                    {occ.benefits.map((b) => (
                      <li key={b} className="flex items-start gap-1.5">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
                        {b}
                      </li>
                    ))}
                  </ul>
                </div>
                <BookButton
                  occasion={occ.title}
                  className="w-full rounded-xl bg-surface-2 px-4 py-2.5 text-sm font-bold text-ink transition hover:bg-brand hover:text-on-brand"
                >
                  Book for {occ.title}
                </BookButton>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

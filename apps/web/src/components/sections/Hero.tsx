import { ArrowRight, Calendar, Clock, Leaf, Star, UtensilsCrossed } from "lucide-react";
import { site, type DayKey, type OpeningHours } from "@shared/config/site";
import type { MenuItem } from "@/data/menu/types";
import { BookButton } from "@/components/booking/BookButton";
import { StatusPill } from "@/components/ui/StatusPill";
import { DappledLight, FallingLeaves, Fireflies, GroundFoliage, Vines } from "@/components/forest/Ambience";
import { CanopyCluster } from "@/components/forest/Canopy";
import Image from "next/image";
import { OfferPrice } from "@/components/offers/OfferProvider";
import { groupHours } from "@shared/lib/hours";
import { WhatsAppIcon } from "@shared/components/ui/WhatsAppIcon";

/**
 * Vines hang in the empty side gutters (outside the 80rem content column), so
 * they never cover the copy or the food photo. x is a percentage of the gutter.
 */
const LEFT_VINES = [
  { x: 22, length: 300, delay: 0 },
  { x: 52, length: 470, delay: -2.5 },
  { x: 80, length: 220, delay: -4 },
];
const RIGHT_VINES = [
  { x: 20, length: 240, delay: -1.2 },
  { x: 48, length: 420, delay: -3.1 },
  { x: 78, length: 330, delay: -0.6 },
];

/**
 * Mirrors Spicy Garden's Hero (DESIGN_SYSTEM §2.3): badges, gradient headline,
 * motto + description, three CTAs, proof row; square image card with a tag,
 * dish title and glass price chip. Forest ambience added around it (§7.5).
 */
export function Hero({ spotlight, dishCount, hours }: { spotlight: MenuItem | null; dishCount: number; hours: Record<DayKey, OpeningHours> }) {
  // "Open daily" only when every day has the same hours; otherwise the first group ("Mon – Fri: …")
  const groups = groupHours(hours);
  const hoursLine =
    groups.length === 1 ? (hours.mon.open ? `Open daily · ${groups[0].hours}` : null) : `${groups[0].days}: ${groups[0].hours} · see all hours`;

  return (
    <section
      id="hero"
      aria-label={`Welcome to ${site.name}`}
      className="relative isolate overflow-hidden bg-gradient-to-b from-forest-50/60 via-canvas to-canvas pb-16 pt-[calc(7rem+var(--closure-banner-h,0px))] md:pb-24 md:pt-[calc(9rem+var(--closure-banner-h,0px))] dark:from-canvas dark:via-canvas"
    >
      {/* Creative layer: light, canopy, vines, falling leaves, fireflies */}
      <DappledLight className="-z-10" />
      <Fireflies className="-z-10" />
      <CanopyCluster className="absolute -left-10 top-0 -z-10 w-52 sm:w-72 md:w-96" />
      <CanopyCluster flip className="absolute -right-10 -top-2 -z-10 w-44 sm:w-60 md:w-80" />
      {/* Side gutters: hanging vines (wide screens only, where the gutters are empty) */}
      <div className="absolute inset-y-0 left-0 -z-10 hidden w-[calc((100%-80rem)/2)] min-[1440px]:block">
        <Vines strands={LEFT_VINES} baseWidth={100} />
      </div>
      <div className="absolute inset-y-0 right-0 -z-10 hidden w-[calc((100%-80rem)/2)] min-[1440px]:block">
        <Vines strands={RIGHT_VINES} baseWidth={100} />
      </div>
      {/* Bottom corners: ferns rising from the forest floor */}
      <GroundFoliage className="absolute -bottom-4 -left-6 -z-10 w-40 sm:w-56 lg:w-72" />
      <GroundFoliage flip className="absolute -bottom-4 -right-6 -z-10 w-32 sm:w-48 lg:w-64" />
      <FallingLeaves className="-z-10" />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-8">
          {/* Left: copy */}
          <div className="space-y-6 text-center lg:col-span-7 lg:text-left">
            {/* Top badges */}
            <div className="inline-flex flex-wrap items-center justify-center gap-2 lg:justify-start">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-soft-ink shadow-card">
                <Leaf className="size-3.5" aria-hidden />
                Forest-themed restaurant &amp; cafe in {site.contact.neighbourhood}
              </span>
              <StatusPill />
            </div>

            {/* Headline */}
            <h1 className="text-display text-balance text-ink">
              Dine in a forest,{" "}
              <span className="bg-gradient-to-r from-forest-600 via-forest-500 to-clay-500 bg-clip-text text-transparent dark:from-forest-300 dark:via-forest-300 dark:to-clay-300">
                right here in {site.contact.locality}.
              </span>
            </h1>

            {/* Motto & description */}
            <p className="mx-auto max-w-2xl text-lead text-ink-muted lg:mx-0">
              <strong className="font-medium text-ink">The forest vibe {site.contact.locality} has been waiting for.</strong> Lush
              trees, hanging vines and firefly lights create a magical jungle ambience for delicious food, tasty bites and
              celebrations you&apos;ll want to linger over.
            </p>

            {/* Three CTAs (as in Spicy Garden) */}
            <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row lg:justify-start">
              <a
                href="#menu"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-7 py-3.5 text-sm font-bold text-on-brand shadow-raised transition hover:bg-brand-hover active:scale-95 sm:w-auto"
              >
                Explore full menu <ArrowRight className="size-4" aria-hidden />
              </a>
              <BookButton
                occasion="Birthday parties"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface px-6 py-3.5 text-sm font-bold text-ink shadow-card transition hover:bg-surface-2 sm:w-auto"
              >
                <Calendar className="size-4 text-brand-text" aria-hidden /> Book celebration
              </BookButton>
              <a
                href={`https://wa.me/${site.contact.whatsappE164}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-success/30 bg-success-soft px-5 py-3.5 text-sm font-bold text-success-ink transition hover:opacity-90 sm:w-auto"
              >
                <WhatsAppIcon className="size-4" brand /> WhatsApp order
              </a>
            </div>

            {/* Proof row */}
            <div className="flex flex-wrap items-center justify-center gap-6 border-t border-line pt-4 text-xs text-ink-muted lg:justify-start">
              {site.rating ? (
                <a href={site.rating.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:opacity-85">
                  <span className="flex text-star" aria-hidden>
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star key={i} className="size-4 fill-star" />
                    ))}
                  </span>
                  <span className="font-bold text-ink">{site.rating.value} / 5</span>
                  <span>({site.rating.count} Google reviews)</span>
                </a>
              ) : (
                <span className="flex items-center gap-1.5">
                  <Star className="size-4 text-star" aria-hidden />
                  <span>Loved your visit? Rate us on Google</span>
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <UtensilsCrossed className="size-4 text-accent-text" aria-hidden />
                <span className="font-semibold text-ink">{dishCount} delicious dishes</span>
              </span>
              {hoursLine && (
                <a href="#location" className="flex items-center gap-1.5 hover:text-ink">
                  <Clock className="size-4 text-brand-text" aria-hidden />
                  <span>{hoursLine}</span>
                </a>
              )}
            </div>
          </div>

          {/* Right: the real dining room (gallery photo), with today's chef's pick as a chip */}
          <div className="relative lg:col-span-5">
            <div className="relative mx-auto max-w-md lg:max-w-none">
              <div className="group relative overflow-hidden rounded-3xl border-4 border-surface shadow-overlay">
                <div className="relative aspect-4/3 sm:aspect-square">
                  <Image
                    src={site.photos.hero.src}
                    alt={site.photos.hero.alt}
                    fill
                    priority
                    fetchPriority="high"
                    sizes="(max-width: 1024px) 90vw, 40vw"
                    className="object-cover object-center transition duration-700 motion-safe:group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/10" />
                  <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3 text-white">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-widest text-honey-300">Inside {site.name}</p>
                      <p className="font-display text-lg font-semibold sm:text-xl">Dinner under the canopy</p>
                    </div>
                    {spotlight && (
                      <a
                        href="#specialties"
                        className="max-w-[55%] rounded-xl border border-white/30 bg-white/20 px-3 py-1.5 text-right backdrop-blur-md transition hover:bg-white/30"
                      >
                        <p className="text-xs font-medium uppercase text-white/85">Chef&apos;s pick</p>
                        <p className="truncate text-sm font-semibold">{spotlight.name}</p>
                        <p className="text-base font-bold text-honey-300">
                          {spotlight.variants?.length ? "from " : ""}
                          <OfferPrice amount={spotlight.price} wasClassName="text-white/75" />
                        </p>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

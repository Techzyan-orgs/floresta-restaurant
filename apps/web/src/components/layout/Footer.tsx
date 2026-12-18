import { ArrowUp, Clock, MapPin, Phone } from "lucide-react";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { site, type DayKey, type OpeningHours } from "@shared/config/site";
import type { Menu } from "@/data/menu/types";
import { Fireflies } from "@/components/forest/Ambience";
import { NightSky } from "@/components/forest/NightSky";
import { ChristmasFooterLink } from "@/components/festive/ChristmasFooterLink";
import { FacebookIcon } from "@/components/ui/FacebookIcon";
import { InstagramIcon } from "@/components/ui/InstagramIcon";
import { Logo } from "@shared/components/ui/Logo";
import { formatINR } from "@shared/lib/format";
import { groupHours } from "@shared/lib/hours";

/** Cached so the current year doesn't make the prerendered page dynamic. */
async function CopyrightYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}

/** Same links as Spicy Garden's footer */
const quickLinks = [
  { label: "Home", href: "/#hero" },
  { label: "Our menu & prices", href: "/#menu" },
  { label: "Full menu on one page", href: "/menu" },
  { label: "Chef's specials", href: "/#specialties" },
  { label: "Party bookings", href: "/#occasions" },
  { label: "Forest ambience", href: "/#gallery" },
  { label: "Guest reviews", href: "/#reviews" },
  { label: "Hours & directions", href: "/#location" },
];

/**
 * Mirrors Spicy Garden's Footer (DESIGN_SYSTEM §2.3): brand column, quick
 * links, cuisine highlights, contact & hours; copyright row with back-to-top.
 * Creative: a night sky over a forest, and fireflies.
 */
export function Footer({ menu, hours }: { menu: Menu; hours: Record<DayKey, OpeningHours> }) {
  const highlights = menu.categories.slice(0, 7).map((c) => {
    // Lowest price a guest can actually order: available dishes, and their cheapest option
    const prices = menu.items
      .filter((i) => i.categoryId === c.id && i.available)
      .map((i) => (i.variants?.length ? Math.min(...i.variants.map((v) => v.price)) : i.price));
    return { name: c.name, from: prices.length ? Math.min(...prices) : null };
  });

  return (
    <footer className="relative overflow-hidden border-t border-white/10 bg-deep pb-40 pt-16 text-on-deep/80 sm:pb-36">
      <NightSky />
      <Fireflies nightOnly={false} count={8} />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 border-b border-white/10 pb-12 md:grid-cols-2 lg:grid-cols-5">
          {/* Brand */}
          <div className="space-y-4 lg:col-span-2">
            <div className="space-y-1">
              <Logo onDeep className="h-24" />
              <p className="text-xs font-medium text-honey-300">{site.tagline}</p>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-on-deep/70">{site.description}</p>
            {site.footerAbout.map((t) => (
              <p key={t.slice(0, 24)} className="max-w-sm text-sm leading-relaxed text-on-deep/60">
                {t}
              </p>
            ))}
            <div className="flex items-center gap-3 pt-2">
              <a
                href={site.contact.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="flex size-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-on-deep transition hover:border-clay-400 hover:bg-clay-600"
              >
                <InstagramIcon className="size-4" />
              </a>
              <a
                href={site.contact.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="flex size-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-on-deep transition hover:border-[#1877F2] hover:bg-[#1877F2]"
              >
                <FacebookIcon className="size-4" />
              </a>
            </div>
          </div>

          {/* Quick links */}
          <div>
            <h4 className="mb-4 font-display text-sm font-bold uppercase tracking-wider text-on-deep">Quick links</h4>
            <ul className="space-y-2 text-sm">
              {quickLinks.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="transition hover:text-honey-300">
                    {l.label}
                  </Link>
                </li>
              ))}
              <ChristmasFooterLink />
            </ul>
          </div>

          {/* Cuisine highlights */}
          <div>
            <h4 className="mb-4 font-display text-sm font-bold uppercase tracking-wider text-on-deep">Cuisine highlights</h4>
            <ul className="space-y-2 text-sm text-on-deep/70">
              {highlights.map((h) => (
                <li key={h.name}>
                  {h.name}
                  {h.from !== null && ` (from ${formatINR(h.from)})`}
                </li>
              ))}
            </ul>
          </div>

          {/* Contact & hours */}
          <div>
            <h4 className="mb-4 font-display text-sm font-bold uppercase tracking-wider text-on-deep">Contact &amp; hours</h4>
            <div className="space-y-3 text-sm text-on-deep/70">
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 size-4 shrink-0 text-honey-300" aria-hidden />
                <span>{site.contact.addressLines.join(", ")}</span>
              </div>
              <div className="flex items-start gap-2">
                <Phone className="mt-0.5 size-4 shrink-0 text-honey-300" aria-hidden />
                <div className="flex flex-col">
                  <a href={`tel:${site.contact.phoneE164}`} className="font-bold text-on-deep hover:underline">
                    {site.contact.phoneDisplay}
                  </a>
                  <a href={`tel:${site.contact.phone2E164}`} className="font-bold text-on-deep hover:underline">
                    {site.contact.phone2Display}
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="mt-0.5 size-4 shrink-0 text-forest-300" aria-hidden />
                <div className="space-y-0.5">
                  {groupHours(hours).map((g) => (
                    <div key={g.days}>
                      {g.days}: {g.hours}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Copyright */}
        <div className="flex flex-col items-center justify-between pt-8 text-xs text-on-deep/60 sm:flex-row">
          <p>
            © <CopyrightYear /> {site.name}. All rights reserved. · FSSAI Lic. No. {site.legal.fssaiLicence}
          </p>
          <nav aria-label="Legal" className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 sm:mt-0">
            <Link href="/privacy" className="hover:text-honey-300">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-honey-300">
              Terms
            </Link>
            <Link href="/refund-policy" className="hover:text-honey-300">
              Cancellation &amp; refunds
            </Link>
          </nav>
          <div className="mt-4 flex items-center gap-4 sm:mt-0">
            <span>{site.contact.addressLines.at(-1)}</span>
            <Link href="/#hero" aria-label="Back to top" className="rounded-full bg-white/5 p-2 text-on-deep transition hover:bg-white/10">
              <ArrowUp className="size-4" aria-hidden />
            </Link>
          </div>
        </div>

        {/* Developer credit, the very last line of the site */}
        <p className="pt-6 text-center text-xs text-on-deep/50">
          Developed by{" "}
          <a href="https://techzyan.org" target="_blank" rel="noopener" className="font-semibold text-on-deep/70 underline-offset-2 transition hover:text-honey-300 hover:underline">
            Techzyan
          </a>
        </p>
      </div>
    </footer>
  );
}

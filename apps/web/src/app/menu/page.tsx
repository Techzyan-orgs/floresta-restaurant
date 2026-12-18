import type { Metadata } from "next";
import { ArrowLeft, MapPin, Phone, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { site } from "@shared/config/site";
import { DietMarks } from "@shared/components/ui/DietMark";
import { Logo } from "@shared/components/ui/Logo";
import { formatINR, cn } from "@shared/lib/format";
import { getMenu } from "@/data/menu/repository";
import { dietsOf } from "@/data/menu/types";
import { getStorefrontSettings } from "@/lib/server/storefront";
import { MENU_PATH, badgeLabels, menuJsonLd, menuSections, weekHours } from "@/lib/menuExport";

const AREA = `${site.contact.neighbourhood}, ${site.contact.locality}`;

export const metadata: Metadata = {
  title: { absolute: `${site.name} Menu & Prices | Restaurant in ${AREA}` },
  description:
    `The full ${site.name} menu with prices: soups, starters, Indo-Chinese, biryani, tandoor, Indian curries, breads, ` +
    `drinks and desserts. Forest-themed restaurant in ${AREA}. Dine in, takeaway or home delivery.`,
  alternates: {
    canonical: MENU_PATH,
    types: { "application/json": "/menu.json", "text/markdown": "/menu.md" },
  },
};

/**
 * The whole menu as one plain page: every category and dish, readable by search engines
 * and AI agents without JavaScript (the homepage's menu is interactive and shows one
 * category at a time). Same live menu as the homepage, refreshed on portal edits.
 * Ordering stays on the homepage; this page links there.
 */
export default function MenuPage() {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link href="/" aria-label={`${site.name} home`}>
            <Logo />
          </Link>
          <Link href="/" className="flex items-center gap-1.5 text-sm font-semibold text-brand-text hover:underline">
            <ArrowLeft className="size-4" aria-hidden /> Back to the website
          </Link>
        </div>
      </header>
      <Suspense fallback={<div className="min-h-screen" aria-busy="true" aria-label="Loading the menu" />}>
        <FullMenu />
      </Suspense>
    </div>
  );
}

async function FullMenu() {
  const [menu, settings] = await Promise.all([getMenu(), getStorefrontSettings()]);
  const sections = menuSections(menu);
  const jsonLd = JSON.stringify(menuJsonLd(menu)).replace(/</g, "\\u003c");

  return (
    <main id="main" className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">{site.name} menu &amp; prices</h1>
      <p className="mt-2 text-sm text-ink-muted sm:text-base">
        Forest-themed restaurant &amp; cafe in {AREA}. Prices in ₹. Dine in, takeaway or home delivery.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link href="/#menu" className="flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover">
          <ShoppingBag className="size-4" aria-hidden /> Order online
        </Link>
        <a href={`tel:${site.contact.phoneE164}`} className="flex items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-4 py-2.5 text-sm font-bold text-ink hover:bg-surface-2">
          <Phone className="size-4" aria-hidden /> {site.contact.phoneDisplay}
        </a>
      </div>

      <nav aria-label="Menu categories" className="mt-8 flex flex-wrap gap-2">
        {sections.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink-muted hover:text-ink">
            {s.name}
          </a>
        ))}
      </nav>

      {sections.map((s) => (
        <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="mt-10 scroll-mt-6">
          <h2 id={`${s.id}-title`} className="border-b border-line pb-2 font-display text-2xl font-bold text-ink">
            {s.name}
          </h2>
          {s.description && <p className="mt-2 text-sm text-ink-muted">{s.description}</p>}
          <ul className="mt-3 divide-y divide-line/70">
            {s.items.map((i) => (
              <li key={i.id} className={cn("flex items-start gap-3 py-3", !i.available && "opacity-60")}>
                <DietMarks diets={dietsOf(i)} size="sm" className="mt-1" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className="font-semibold text-ink">
                      {i.name}
                      {i.portion && <span className="ml-1.5 text-xs font-normal text-ink-subtle">({i.portion})</span>}
                    </h3>
                    {!i.variants?.length && <span className="font-bold tabular-nums text-ink">{formatINR(i.price)}</span>}
                  </div>
                  {i.description && <p className="mt-0.5 text-sm text-ink-muted">{i.description}</p>}
                  {!!i.variants?.length && (
                    <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label={`${i.name} options`}>
                      {i.variants.map((v) => (
                        <li key={v.id} className="text-ink-muted">
                          {v.label} <span className="font-bold tabular-nums text-ink">{formatINR(v.price)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {(badgeLabels(i).length > 0 || !i.available) && (
                    <p className="mt-1 text-xs font-semibold text-ink-subtle">
                      {[...badgeLabels(i), ...(i.available ? [] : ["Sold out right now"])].join(" · ")}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section aria-labelledby="visit-title" className="mt-12 rounded-2xl border border-line bg-surface-2/70 p-6 text-sm text-ink-muted">
        <h2 id="visit-title" className="font-display text-lg font-bold text-ink">
          Visit {site.name}
        </h2>
        <p className="mt-2 flex items-start gap-1.5">
          <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
          <a href={site.contact.mapsUrl} target="_blank" rel="noopener" className="hover:underline">
            {site.contact.addressLines.join(", ")}
          </a>
        </p>
        <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
          {weekHours(settings.hours).map((h) => (
            <li key={h.day}>
              <span className="font-semibold text-ink">{h.day.slice(0, 3)}</span> {h.hours}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-ink-subtle">
          Prices can change; the bill is worked out when you order. Also as{" "}
          <a href="/menu.json" className="underline">JSON</a> and <a href="/menu.md" className="underline">text</a>.
        </p>
      </section>
    </main>
  );
}

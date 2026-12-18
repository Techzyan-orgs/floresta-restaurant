import { CalendarHeart, ChevronDown, Gift, Phone, Snowflake, Sparkles, TreePine, Users, Wine } from "lucide-react";
import Image from "next/image";
import { BookButton } from "@/components/booking/BookButton";
import { FairyLights } from "@/components/festive/FairyLights";
import { DietMark } from "@shared/components/ui/DietMark";
import { christmasCopy } from "@/config/festive";
import { site } from "@shared/config/site";
import { dietsOf, type Menu, type MenuItem } from "@/data/menu/types";
import { closurePhase } from "@shared/lib/closure";
import { christmasSeason, dayKeyOf, dayMonthOf, weekdayOf } from "@/lib/festive";
import { formatDayHours, groupHours } from "@shared/lib/hours";
import type { StorefrontSettings } from "@/lib/server/storefront";
import { showcasePhoto } from "@/lib/showcasePhoto";
import { OfferPrice } from "@/components/offers/OfferProvider";

const PARTIES = [
  { icon: Users, title: "Office Christmas party", text: "Group tables and a menu made for sharing, for your team's year-end celebration." },
  { icon: TreePine, title: "Family Christmas dinner", text: "Christmas Eve or Christmas Day under fairy lights, with veg and non-veg favourites for every age." },
  { icon: Gift, title: "Friends & Secret Santa", text: "Swap gifts over sizzling starters, wok favourites and shared platters." },
  { icon: Wine, title: "New Year's Eve", text: "See the year out in the forest with dinner, mocktails and desserts. Book early: tables are limited." },
];


/** Snowflakes: [left %, delay s, size px, duration s] */
const SNOW: [number, number, number, number][] = Array.from({ length: 26 }, (_, i) => [(i * 37) % 100, (i * 0.83) % 11, 2 + (i % 4), 9 + (i % 5) * 1.6]);

function festivePicks(items: MenuItem[]): MenuItem[] {
  const out: MenuItem[] = [];
  for (const cat of christmasCopy.pickCategories) {
    const inCat = items.filter((i) => i.categoryId === cat && i.available);
    const pick = inCat.find((i) => i.badges?.includes("chefs-pick") || i.badges?.includes("bestseller")) ?? inCat[0];
    if (pick) out.push(pick);
  }
  return out;
}

/**
 * Christmas & New Year section on the homepage (#christmas), shown only during
 * the season set in config/festive.ts. Written for the searches people make in
 * December ("Christmas party venue Kolkata", "Christmas Eve dinner Kolkata",
 * "New Year's Eve party Kolkata"); every phrase is visible on the page, and the
 * questions below are mirrored as FAQPage structured data.
 */
export async function ChristmasSection({ menu, settings }: { menu: Menu; settings: StorefrontSettings }) {
  const { phase, campaign: christmas, today } = await christmasSeason();
  if (phase !== "during") return null;
  const { hours, closure } = settings;

  const picks = festivePicks(menu.items);
  const hoursSummary = groupHours(hours)
    .map((g) => `${g.days}: ${g.hours}`)
    .join("; ");
  // Dishes offered in a veg version (a Fried Rice with a Veg option counts)
  const vegCount = menu.items.filter((i) => dietsOf(i).includes("veg")).length;
  const addressText = site.contact.addressLines.join(", ");
  const xmasDay = christmas.dates.find((d) => d.label === "Christmas Day") ?? christmas.dates[0];
  /** Hours on a festive day: the weekly hours, unless a dated closure covers it */
  const hoursOn = (key: string) => {
    const closed = closure.isActive && (closure.startsOn || closure.endsOn) && closurePhase(closure, new Date(`${key}T12:00:00Z`), "UTC") === "closed";
    const h = hours[dayKeyOf(key)];
    return closed || !h.open || !h.close ? null : formatDayHours(h);
  };
  const xmasHours = hoursOn(xmasDay.key);

  const faqs = [
    {
      q: `Is ${site.name} open on Christmas Day?`,
      a: xmasHours
        ? `Yes. On Christmas Day (${weekdayOf(xmasDay.key)}, ${dayMonthOf(xmasDay.key)}) we're open ${xmasHours}. Festive evenings fill up quickly, so please book your table in advance.`
        : `No, we're closed on Christmas Day (${weekdayOf(xmasDay.key)}, ${dayMonthOf(xmasDay.key)}). Opening hours: ${hoursSummary}.`,
    },
    {
      q: "Can I book an office Christmas party or a New Year's Eve party?",
      a: `Yes. We host office Christmas parties, family dinners and New Year's Eve groups. Book online, or call ${site.contact.phoneDisplay} to plan a bigger group.`,
    },
    {
      q: "Do you have vegetarian options for Christmas dinner?",
      a: `Yes. ${vegCount} dishes on our menu come in a vegetarian version, from tandoori starters and Indo-Chinese mains to mocktails and ice cream.`,
    },
    {
      q: `Where is ${site.name}?`,
      a: `${site.name} is at ${addressText}, a short drive from Salt Lake, New Town and the airport. Opening hours: ${hoursSummary}.`,
    },
  ];

  const faqJsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  }).replace(/</g, "\\u003c");

  const monthShort = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" });
  const week = christmas.dates;
  const span = `${dayMonthOf(week[0].key)} to ${dayMonthOf(week.at(-1)!.key)}`;
  const bookRed =
    "inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-[#8B1A1A] shadow-raised transition hover:bg-honey-100 active:scale-95";

  return (
    <section id="christmas" aria-labelledby="christmas-title" className="relative scroll-mt-20 border-t border-line/60 bg-surface-2 py-20">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd }} />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Festive panel: string of lights, snow, copy and the festive dates as calendar tiles */}
        <div className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(120deg,#4A0E10_0%,#8B1A1A_48%,#9E2222_100%)] px-6 pb-10 pt-14 text-white shadow-overlay sm:px-10 lg:px-14">
          <FairyLights />
          <div aria-hidden className="pointer-events-none absolute inset-0 motion-reduce:hidden">
            {SNOW.map(([left, delay, size, dur], i) => (
              <span
                key={i}
                className="absolute top-0 rounded-full bg-white/80 opacity-0 motion-safe:animate-snow"
                style={{ left: `${left}%`, width: size, height: size, animationDelay: `${delay}s`, animationDuration: `${dur}s` }}
              />
            ))}
          </div>

          <div className="relative grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-8">
            <div className="space-y-5 lg:col-span-6 lg:pr-8">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-widest text-honey-300">
                <Snowflake className="size-3.5" aria-hidden /> Christmas &amp; New Year
              </span>
              <h2 id="christmas-title" className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
                Christmas parties &amp; New Year&apos;s Eve in the forest
              </h2>
              <p className="text-base leading-relaxed text-white/85">
                Looking for a <strong>Christmas party venue in Kolkata</strong> or somewhere special for <strong>Christmas Eve dinner</strong> and{" "}
                <strong>New Year&apos;s Eve</strong>? Celebrate any day of <strong>Christmas week</strong> ({span}) under fairy lights and leafy canopies
                at {site.name} in Baguiati, a short drive from Salt Lake and New Town.
              </p>
              <div className="flex flex-wrap gap-3">
                <BookButton occasion={christmas.bookingOccasion} className={bookRed}>
                  <CalendarHeart className="size-4" aria-hidden /> Book your Christmas table
                </BookButton>
                <a
                  href={`tel:${site.contact.phoneE164}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/30 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
                >
                  <Phone className="size-4 text-honey-300" aria-hidden /> {site.contact.phoneDisplay}
                </a>
              </div>
            </div>

            <div className="relative z-10 lg:col-span-4 lg:-ml-2 lg:mr-6">
              <p className="mb-3 text-xs font-bold uppercase tracking-widest text-white/70">Christmas week · tap a day to book</p>
              <ul className="grid grid-cols-3 gap-2">
                {week.map((d) => {
                  const past = d.key < today;
                  const hrs = hoursOn(d.key);
                  const tile = (
                    <>
                      <span className={`flex items-center justify-between px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white ${d.highlight ? "bg-[#C62828]" : "bg-[#C62828]/60"}`}>
                        {monthShort.format(new Date(`${d.key}T12:00:00Z`))}
                        <span className="font-semibold">{d.key === today ? "Today" : weekdayOf(d.key).slice(0, 3)}</span>
                      </span>
                      <span className="px-2 pt-1 font-display text-2xl font-extrabold leading-none">{Number(d.key.slice(8))}</span>
                      <span className={`px-2 pt-1 text-[11px] leading-tight ${d.highlight ? "font-bold text-[#B71C1C]" : "font-semibold text-forest-800"}`}>{d.label}</span>
                      <span className="mt-auto px-2 pb-2 pt-0.5 text-[10px] font-medium text-forest-700">{past ? "Over" : (hrs ?? "Closed")}</span>
                    </>
                  );
                  const box = "flex h-full w-full flex-col overflow-hidden rounded-xl bg-white text-left text-forest-950 shadow-card";
                  return (
                    <li key={d.key}>
                      {past || !hrs ? (
                        <div className={`${box} opacity-55`} aria-label={`${weekdayOf(d.key)} ${dayMonthOf(d.key)}: ${past ? "over" : "closed"}`}>
                          {tile}
                        </div>
                      ) : (
                        <BookButton
                          occasion={d.highlight ? `${d.label} ${d.key.slice(0, 4)}` : christmas.bookingOccasion}
                          date={d.key}
                          className={`${box} transition hover:-translate-y-0.5 hover:shadow-raised`}
                        >
                          {tile}
                        </BookButton>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-xs text-white/70">Tables go fast in the last week of December, so book ahead.</p>
            </div>

            {/* Full decorated tree with gifts (Pixabay Content License: public/images/festive/CREDITS.txt), lit by a warm glow */}
            <div aria-hidden className="relative hidden self-end lg:col-span-2 lg:-mb-10 lg:block">
              <div className="absolute bottom-6 inset-x-0 mx-auto h-80 rounded-full bg-[radial-gradient(ellipse,rgba(255,211,110,0.4),transparent_65%)] blur-xl" />
              <div className="absolute inset-x-8 -bottom-1 h-4 rounded-[50%] bg-black/40 blur-md" />
              <Image src="/images/festive/christmas-tree-full.webp" alt="" width={636} height={900} sizes="(min-width: 1024px) 320px, 0px" className="relative -ml-10 -mr-11 h-auto w-[calc(100%+5.25rem)] max-w-none drop-shadow-[0_14px_20px_rgba(0,0,0,0.5)]" />
            </div>
          </div>
        </div>

        {/* Parties · festive picks · questions */}
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-3xl border border-line bg-surface p-6 shadow-card">
            <h3 className="font-display text-lg font-bold text-ink">Christmas parties, the forest way</h3>
            <ul className="mt-4 space-y-4">
              {PARTIES.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#C62828]/10 text-[#C62828] dark:bg-[#F28B82]/15 dark:text-[#F28B82]">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <BookButton occasion={title} className="text-left text-sm font-bold text-ink hover:text-brand-text hover:underline">
                      {title}
                    </BookButton>
                    <p className="text-xs leading-relaxed text-ink-muted">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-3xl border border-line bg-surface p-6 shadow-card">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-ink">Festive picks</h3>
              <a href="#menu" className="text-xs font-bold text-brand-text hover:underline">
                Full menu →
              </a>
            </div>
            <ul className="mt-4 space-y-2.5">
              {picks.map((item) => {
                const photo = item.imageUrl ?? showcasePhoto(item.name);
                const from = item.variants?.length ? Math.min(...item.variants.map((v) => v.price)) : item.price;
                return (
                  <li key={item.id} className="flex items-center gap-3">
                    <div className="relative size-11 shrink-0 overflow-hidden rounded-xl bg-surface-2">
                      {photo ? (
                        <Image src={photo} alt={item.name} fill sizes="44px" className="object-cover" />
                      ) : (
                        <span className="flex size-full items-center justify-center text-honey-500">
                          <Sparkles className="size-4" aria-hidden />
                        </span>
                      )}
                    </div>
                    <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-semibold text-ink">
                      <DietMark diet={item.diet} size="sm" /> <span className="truncate">{item.name}</span>
                    </p>
                    <span className="shrink-0 text-sm font-bold tabular-nums text-brand-text">
                      {item.variants?.length ? "from " : ""}
                      <OfferPrice amount={from} wasClassName="text-ink-subtle" />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="rounded-3xl border border-line bg-surface p-6 shadow-card">
            <h3 className="font-display text-lg font-bold text-ink">Questions</h3>
            <div className="mt-3 divide-y divide-line">
              {faqs.map((f) => (
                <details key={f.q} className="group py-2.5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                    <h4 className="text-sm font-semibold text-ink">{f.q}</h4>
                    <ChevronDown className="size-4 shrink-0 text-ink-subtle transition group-open:rotate-180" aria-hidden />
                  </summary>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

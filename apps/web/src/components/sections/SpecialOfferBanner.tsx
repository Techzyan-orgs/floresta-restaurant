"use client";

import { ArrowRight, Check, Copy, Flame, Sparkles, Tag, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import type { ActiveOffer } from "@/lib/server/storefront";
import { LeafIcon } from "@/components/forest/leaves";
import { describeSchedule, offerWindow } from "@shared/lib/offerSchedule";

function subscribeSecond(onChange: () => void) {
  const t = window.setInterval(onChange, 1000);
  return () => window.clearInterval(t);
}
const getSecond = () => Math.floor(Date.now() / 1000);

const DISMISS_KEY = "floresta_dismissed_offer_id";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
/** "24 Dec, 11:30 pm" in IST, built by hand so server and browser render the exact same text */
function endsLabel(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 330 * 60_000);
  const h = d.getUTCHours();
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}
function subscribeStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/**
 * Mirrors Spicy Garden's SpecialOfferBanner layout (DESIGN_SYSTEM §2.3), in a bright saffron card
 * with tagline + discount, title, description, minimum order; countdown boxes,
 * coupon copy and CTA on the right; dismissible for the session.
 */
export function SpecialOfferBanner({ offer }: { offer: ActiveOffer | null }) {
  const nowSec = useSyncExternalStore(subscribeSecond, getSecond, () => null);
  const storedDismiss = useSyncExternalStore(
    subscribeStorage,
    () => sessionStorage.getItem(DISMISS_KEY),
    () => null,
  );
  const [dismissedNow, setDismissedNow] = useState(false);
  const [copied, setCopied] = useState(false);

  // Rendered on the server too (no layout shift when it appears); only the countdown digits wait for the browser clock
  if (!offer) return null;
  const startMs = new Date(offer.startsAt).getTime();
  const endMs = new Date(offer.endsAt).getTime();
  // Open = the offer (and coupon) applies right now; otherwise count down to its next start.
  // Repeating offers ("every day 6–10 pm") open and close on their schedule.
  const win =
    nowSec === null
      ? undefined
      : offerWindow(offer.schedule, startMs, endMs, nowSec * 1000);
  if (win === null || dismissedNow || storedDismiss === offer.id) return null;
  const open = win ? win.open : offer.openAtRender;
  const notStarted =
    nowSec === null ? offer.upcomingAtRender : nowSec * 1000 < startMs;
  const upcoming = !open;
  const scheduleText = describeSchedule(offer.schedule);
  const left = win
    ? Math.max(0, Math.ceil((win.at - nowSec! * 1000) / 1000))
    : null;
  const targetIso = win
    ? new Date(win.at).toISOString()
    : open
      ? offer.endsAt
      : offer.startsAt;

  const parts = [
    {
      label: "Days",
      value: left === null ? null : Math.floor(left / 86400),
      show: left === null || left >= 86400,
    },
    {
      label: "Hours",
      value: left === null ? null : Math.floor((left % 86400) / 3600),
      show: true,
    },
    {
      label: "Mins",
      value: left === null ? null : Math.floor((left % 3600) / 60),
      show: true,
    },
    { label: "Secs", value: left === null ? null : left % 60, show: true },
  ].filter((p) => p.show);

  return (
    <section
      aria-label="Limited-time special offer"
      className="relative z-20 mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 lg:px-8"
    >
      {/* Bright saffron card that stands out from the forest page; text sits on the darker left (AA on white text) */}
      <div className="relative overflow-hidden rounded-3xl border border-honey-300/60 bg-[linear-gradient(110deg,#9A3412_0%,#C2410C_42%,#EA580C_78%,#F59E0B_100%)] p-5 text-white shadow-[0_18px_50px_-12px_rgb(234_88_12/0.55)] sm:p-7">
        <div className="pointer-events-none absolute -right-10 -top-16 size-64 rounded-full bg-honey-300/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/4 size-56 rounded-full bg-clay-300/30 blur-3xl" />
        {/* Light sweep */}
        <div className="pointer-events-none absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-white/25 to-transparent motion-safe:animate-shine" />
        {/* Creative: leaves tucked into the banner corners */}
        <LeafIcon
          kind="monstera"
          className="pointer-events-none absolute -bottom-8 right-1/3 size-28 rotate-12 text-white/10"
        />
        <LeafIcon
          kind="broad"
          className="pointer-events-none absolute -left-4 top-2 size-16 -rotate-45 text-white/15"
        />

        <button
          type="button"
          onClick={() => {
            setDismissedNow(true);
            try {
              sessionStorage.setItem(DISMISS_KEY, offer.id);
            } catch {
              // storage unavailable: hidden for this page view
            }
          }}
          aria-label="Dismiss offer"
          className="absolute right-3 top-3 z-10 flex size-9 items-center justify-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white"
        >
          <X className="size-4" aria-hidden />
        </button>

        <div className="relative z-10 flex flex-col items-center justify-between gap-6 lg:flex-row">
          {/* Left: discount sticker, badge, title, details */}
          <div className="flex max-w-3xl flex-1 flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
            {offer.discountLabel && (
              <div className="flex size-24 shrink-0 -rotate-6 flex-col items-center justify-center rounded-full border-4 border-dashed border-clay-600/40 bg-white text-clay-700 shadow-raised sm:size-28">
                <Sparkles className="size-4 text-honey-700" aria-hidden />
                <span className="px-1 text-center font-display text-xl font-black leading-tight sm:text-2xl">
                  {offer.discountLabel}
                </span>
              </div>
            )}
            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white ring-1 ring-white/40 backdrop-blur-sm">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full rounded-full bg-white opacity-75 motion-safe:animate-ping" />
                  <span className="relative inline-flex size-2 rounded-full bg-white" />
                </span>
                <Flame className="size-3.5 text-honey-100" aria-hidden />
                {open
                  ? offer.tagline
                  : notStarted || !scheduleText
                    ? "Coming soon"
                    : "Back soon"}
              </span>
              <h2 className="font-display text-3xl font-black tracking-tight text-white drop-shadow-sm sm:text-4xl">
                {offer.title}
              </h2>
              <p className="text-base font-medium text-white">
                {offer.description}
              </p>
              {scheduleText ? (
                <p className="text-sm font-bold text-white">
                  {scheduleText}
                  {notStarted ? `, from ${endsLabel(offer.startsAt)}` : ""} ·
                  until {endsLabel(offer.endsAt)}
                </p>
              ) : (
                upcoming && (
                  <p className="text-sm font-bold text-white">
                    Valid from {endsLabel(offer.startsAt)} to{" "}
                    {endsLabel(offer.endsAt)}.
                  </p>
                )
              )}
              {offer.minOrder && (
                <p className="text-xs font-semibold text-white/90">
                  *Applicable on orders of ₹{offer.minOrder} and above.
                </p>
              )}
            </div>
          </div>

          {/* Right: countdown, coupon, CTA */}
          <div className="flex shrink-0 flex-col items-center gap-4 sm:flex-row lg:flex-col">
            {/* role="timer" is not announced every second (aria-live off by default for timers) */}
            <div className="flex flex-col items-center gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-white/90">
                {upcoming ? "Starts in" : "Ends in"}
              </span>
              <div
                className="flex items-center gap-2 text-center"
                role="timer"
                aria-label={
                  upcoming
                    ? `Offer starts ${endsLabel(targetIso)}`
                    : `Offer ends ${endsLabel(targetIso)}`
                }
              >
                {parts.map((p) => (
                  <div
                    key={p.label}
                    aria-hidden
                    className="min-w-14 rounded-2xl bg-white px-2.5 py-1.5 shadow-card"
                  >
                    <span className="block font-mono text-xl font-black leading-none text-clay-700">
                      {p.value === null
                        ? "--"
                        : String(p.value).padStart(2, "0")}
                    </span>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-clay-800/80">
                      {p.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {offer.couponCode && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(offer.couponCode!);
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 2000);
                    } catch {
                      /* clipboard blocked: the code is visible anyway */
                    }
                  }}
                  className="flex items-center gap-1.5 rounded-xl border-2 border-dashed border-white/80 bg-white/15 px-3 py-2 font-mono text-sm font-bold text-white transition hover:bg-white/25 active:scale-95"
                  aria-label={`Copy coupon code ${offer.couponCode}`}
                >
                  <Tag className="size-3.5" aria-hidden />
                  {offer.couponCode}
                  {copied ? (
                    <span className="ml-1 flex items-center font-sans text-xs">
                      <Check className="mr-0.5 size-3" aria-hidden /> Copied!
                    </span>
                  ) : (
                    <Copy className="ml-0.5 size-3 text-white/80" aria-hidden />
                  )}
                </button>
              )}
              <a
                href={offer.ctaHref}
                className="flex items-center gap-1.5 rounded-xl bg-white px-6 py-3 text-sm font-black text-clay-700 shadow-raised transition hover:bg-honey-100 active:scale-95 motion-safe:animate-ring-pulse"
              >
                {offer.ctaText} <ArrowRight className="size-4" aria-hidden />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

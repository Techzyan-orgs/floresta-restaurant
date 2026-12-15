"use client";

import { Clock, ExternalLink, MapPin, Navigation, Phone } from "lucide-react";
import { site } from "@shared/config/site";
import { ForestEdge } from "@/components/forest/ForestEdge";
import { LeafArt } from "@/components/ui/LeafArt";
import { AlertTriangle } from "lucide-react";
import { computeStatus, useStoreSettings } from "@shared/components/store/StoreSettings";
import { DAY_LABEL, DAY_ORDER, formatDayHours } from "@shared/lib/hours";
import { closurePhase, closureRange, reopensLabel } from "@shared/lib/closure";
import { FacebookIcon } from "@/components/ui/FacebookIcon";
import { InstagramIcon } from "@/components/ui/InstagramIcon";
import { cn } from "@shared/lib/format";
import { useMinuteClock } from "@/lib/useMinuteClock";
import { WhatsAppIcon } from "@shared/components/ui/WhatsAppIcon";

const statusChip = {
  open: "border-success/30 bg-success-soft text-success-ink",
  "closing-soon": "border-warning/30 bg-warning-soft text-warning-ink",
  closed: "border-danger/30 bg-danger-soft text-danger-ink",
} as const;

/**
 * Mirrors Spicy Garden's LocationContact (DESIGN_SYSTEM §2.3): centred chip
 * header; left column with address card, call/WhatsApp tiles, opening-hours
 * card (Today highlight) and Instagram card; right 7-column map with overlay card.
 */
export function LocationContact() {
  const { contact } = site;
  const settings = useStoreSettings();
  const minute = useMinuteClock();
  const status = minute === null ? null : computeStatus(settings, new Date(minute * 60_000));
  const closure = settings.closure;
  const phase = minute === null ? "none" : closurePhase(closure, new Date(minute * 60_000), site.timezone);
  const closureDates = closureRange(closure);
  const reopens = reopensLabel(closure);

  return (
    <section id="location" className="relative scroll-mt-20 border-t border-line/60 bg-surface-2 py-20">
      <ForestEdge className="text-surface-2" />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-12 max-w-3xl text-center">
          <span className="mb-2 inline-block rounded-full border border-brand/30 bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-soft-ink">
            Visit &amp; contact us
          </span>
          <h2 className="font-display text-3xl font-bold text-ink sm:text-4xl">Visit the best forest-themed restaurant in {site.contact.neighbourhood}, {site.contact.locality}</h2>
          <p className="mt-2 text-sm text-ink-muted">
            In {contact.landmark}, {contact.locality}. Come for the jungle ambience and delicious food, order a takeaway, or call ahead to book a table.
          </p>
        </div>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Information column */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-3xl border border-line bg-surface p-6 shadow-card">
              <div className="flex items-start gap-3.5">
                <div className="leaf-shape bg-brand-soft p-3 text-brand-soft-ink">
                  <MapPin className="size-6" aria-hidden />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-ink">Address</h3>
                  <p className="mt-1 text-sm font-medium text-ink-muted">{contact.addressLines.join(", ")}</p>
                  <a
                    href={contact.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-brand-text hover:underline"
                  >
                    <Navigation className="size-3.5" aria-hidden /> Get directions on Google Maps
                  </a>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col items-center rounded-2xl border border-line bg-surface p-4 text-center shadow-card">
                <span className="mb-2 flex size-10 items-center justify-center rounded-full bg-brand-soft text-brand-soft-ink">
                  <Phone className="size-5" aria-hidden />
                </span>
                <span className="text-xs font-semibold uppercase text-ink-subtle">Direct call</span>
                <a href={`tel:${contact.phoneE164}`} className="mt-0.5 text-sm font-bold text-ink hover:text-brand-text hover:underline">
                  {contact.phoneDisplay}
                </a>
                <a href={`tel:${contact.phone2E164}`} className="text-sm font-bold text-ink hover:text-brand-text hover:underline">
                  {contact.phone2Display}
                </a>
              </div>
              <a
                href={`https://wa.me/${contact.whatsappE164}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center rounded-2xl border border-line bg-surface p-4 text-center shadow-card transition hover:border-success"
              >
                <span className="mb-2 flex size-10 items-center justify-center rounded-full bg-success-soft text-success-ink">
                  <WhatsAppIcon className="size-5" brand />
                </span>
                <span className="text-xs font-semibold uppercase text-ink-subtle">WhatsApp</span>
                <span className="mt-0.5 text-sm font-bold text-ink">Chat now</span>
              </a>
            </div>

            <div className="rounded-3xl border border-line bg-surface p-6 shadow-card">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="size-5 text-brand-text" aria-hidden />
                  <h3 className="font-display text-sm font-bold text-ink">Opening hours</h3>
                </div>
                {status && (
                  <span className={cn("rounded-full border px-2.5 py-0.5 text-xs font-semibold", statusChip[status.state])}>{status.label}</span>
                )}
              </div>
              {phase !== "none" && (
                <div className={cn("mb-3.5 rounded-2xl border p-3", phase === "closed" ? "border-danger/30 bg-danger-soft text-danger-ink" : "border-warning/30 bg-warning-soft text-warning-ink")}>
                  <p className="flex items-center gap-1.5 text-sm font-bold">
                    <AlertTriangle className="size-4 shrink-0" aria-hidden /> {closure.title || (phase === "closed" ? "Closed" : "Upcoming closure")}
                  </p>
                  {closureDates && <p className="mt-1 text-sm font-semibold">Closed {closureDates}</p>}
                  {closure.message && <p className="mt-1 text-sm">{closure.message}</p>}
                  {reopens && <p className="mt-1 text-xs font-semibold">Reopening: {reopens}</p>}
                </div>
              )}
              <div className="space-y-1.5 text-sm">
                {DAY_ORDER.map((day) => {
                  const isToday = status?.today === day;
                  return (
                    <div
                      key={day}
                      className={cn(
                        "flex items-center justify-between rounded-xl px-2.5 py-1.5 transition",
                        isToday ? "border border-success/40 bg-success-soft font-medium text-success-ink shadow-card" : "border-b border-line last:border-0"
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <span className={isToday ? "font-bold" : "font-medium text-ink-muted"}>{DAY_LABEL[day]}</span>
                        {isToday && <span className="rounded-full bg-success px-2 py-0.5 text-xs font-bold tracking-wide text-surface">Today</span>}
                      </span>
                      <span className={cn("tabular-nums", isToday ? "font-bold" : "font-semibold text-ink")}>{formatDayHours(settings.hours[day])}</span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 text-xs italic text-ink-subtle">{site.kitchenNote}</p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <a
                href={contact.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-2xl border border-line bg-gradient-to-r from-forest-100/60 via-honey-100/50 to-clay-100/60 p-4 transition hover:opacity-90 dark:from-forest-900/60 dark:via-forest-950/50 dark:to-clay-950/60"
              >
                <span className="flex items-center gap-3">
                  <span className="rounded-xl bg-brand p-2 text-on-brand">
                    <InstagramIcon className="size-5" />
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-ink">Follow our Instagram</span>
                    <span className="block text-xs text-ink-subtle">{contact.instagramHandle}</span>
                  </span>
                </span>
                <ExternalLink className="size-4 text-ink-subtle" aria-hidden />
              </a>
              <a
                href={contact.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-2xl border border-line bg-gradient-to-r from-forest-100/60 via-honey-100/50 to-clay-100/60 p-4 transition hover:opacity-90 dark:from-forest-900/60 dark:via-forest-950/50 dark:to-clay-950/60"
              >
                <span className="flex items-center gap-3">
                  <span className="rounded-xl bg-brand p-2 text-on-brand">
                    <FacebookIcon className="size-5" />
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-ink">Like us on Facebook</span>
                    <span className="block text-xs text-ink-subtle">{contact.facebookName}</span>
                  </span>
                </span>
                <ExternalLink className="size-4 text-ink-subtle" aria-hidden />
              </a>
            </div>
          </div>

          {/* Map column */}
          <div className="relative h-[420px] overflow-hidden rounded-3xl border border-line shadow-raised lg:col-span-7 lg:h-[580px]">
            {contact.mapEmbedUrl ? (
              <iframe
                title={`${site.name} location map`}
                src={contact.mapEmbedUrl}
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                className="size-full border-0"
              />
            ) : (
              /* Illustrated map until the embed URL is configured */
              <div className="relative flex size-full items-center justify-center bg-gradient-to-br from-forest-100 via-forest-50 to-honey-100 dark:from-forest-900 dark:via-forest-950 dark:to-forest-900">
                <svg aria-hidden className="absolute inset-0 size-full text-forest-300/50 dark:text-forest-800/60" preserveAspectRatio="none" viewBox="0 0 400 300">
                  <path d="M0 210C80 180 140 230 220 190S340 150 400 170" stroke="currentColor" strokeWidth="10" fill="none" />
                  <path d="M120 0C130 80 100 160 150 300" stroke="currentColor" strokeWidth="7" fill="none" />
                  <path d="M300 0C280 90 320 200 290 300" stroke="currentColor" strokeWidth="5" fill="none" />
                </svg>
                <LeafArt className="absolute -left-6 -top-6 h-56 -rotate-12 text-forest-500/25 dark:text-forest-300/15" />
                <LeafArt className="absolute -bottom-8 right-6 h-64 rotate-12 text-forest-500/25 dark:text-forest-300/15" />
                <span className="relative flex size-16 items-center justify-center rounded-full bg-surface text-brand-text shadow-raised">
                  <MapPin className="size-8" aria-hidden />
                </span>
              </div>
            )}
            <div className="absolute inset-x-4 bottom-4 flex items-center justify-between rounded-2xl border border-line bg-surface/90 p-3.5 shadow-raised backdrop-blur-md">
              <div>
                <p className="text-sm font-bold text-ink">{site.name}</p>
                <p className="text-xs text-ink-subtle">{contact.addressLines.join(", ")}</p>
              </div>
              <a
                href={contact.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-brand px-3.5 py-1.5 text-sm font-bold text-on-brand shadow-card transition hover:bg-brand-hover"
              >
                Directions
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

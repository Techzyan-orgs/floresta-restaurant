"use client";

import { ArrowRight, CalendarOff, CalendarClock, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { site } from "@shared/config/site";
import { useStoreSettings } from "@shared/components/store/StoreSettings";
import { closurePhase, closureRange, reopensLabel } from "@shared/lib/closure";
import { cn } from "@shared/lib/format";
import { useMinuteClock } from "@/lib/useMinuteClock";

/**
 * Spicy Garden's ClosureNoticeBanner, at the top of the navbar:
 *   before the dates → "Heads-up" (ordering still open)
 *   during the dates → "Closed" (ordering closed by the website and the database)
 * Hidden after the closure ends. Dismissable for the session. Publishes its
 * height as --closure-banner-h so the hero keeps clear of the taller header.
 */
export function ClosureBanner() {
  const { closure, closurePhaseAtRender } = useStoreSettings();
  const minute = useMinuteClock();
  const key = `floresta_closure_dismissed:${closure.startsOn ?? ""}:${closure.endsOn ?? ""}:${closure.title ?? ""}`;
  const dismissedStored = useSyncExternalStore(
    () => () => {},
    () => sessionStorage.getItem(key) === "1",
    () => false
  );
  const [dismissedNow, setDismissedNow] = useState(false);
  const ref = useRef<HTMLElement>(null);

  // Server render + hydration use the phase computed when the data was cached (so the banner is in the
  // first paint, no layout shift); afterwards the browser clock takes over
  const phase = minute === null ? closurePhaseAtRender : closurePhase(closure, new Date(minute * 60_000), site.timezone);
  const visible = phase !== "none" && !dismissedStored && !dismissedNow;

  useEffect(() => {
    const root = document.documentElement;
    const el = ref.current;
    if (!visible || !el) {
      root.style.removeProperty("--closure-banner-h");
      return;
    }
    const set = () => root.style.setProperty("--closure-banner-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--closure-banner-h");
    };
  }, [visible]);

  if (!visible) return null;

  const range = closureRange(closure);
  const reopens = reopensLabel(closure);
  const upcoming = phase === "upcoming";
  const Icon = upcoming ? CalendarClock : CalendarOff;
  // "Durga Puja holiday · Closed 4–10 Dec"; a bare "Closed" title isn't repeated
  const title = closure.title?.trim() && !/^closed.?$/i.test(closure.title.trim()) ? closure.title.trim() : null;
  const when = range ? `Closed ${range}` : "Closed";
  const headline = title ? `${title} · ${when}` : when;

  return (
    <aside
      ref={ref}
      aria-label={upcoming ? "Upcoming closure" : "Cafe closed"}
      className={cn(
        "relative w-full text-white shadow-card",
        upcoming ? "bg-[linear-gradient(90deg,#92400E,#B45309,#C2410C)]" : "bg-[linear-gradient(90deg,#991B1B,#B91C1C,#9A3412)]"
      )}
    >
      {/* Until the exact height is measured: a close estimate, so the hero is placed right in the first paint */}
      {minute === null && <style>{":root{--closure-banner-h:4.5rem}@media (min-width:640px){:root{--closure-banner-h:3.25rem}}"}</style>}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-3 py-2 sm:px-6 lg:px-8">
        <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/20 sm:mt-0">
            <Icon className="size-4" aria-hidden />
          </span>
          <div className="min-w-0 text-xs sm:text-sm">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="rounded-md bg-black/25 px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider">{upcoming ? "Heads-up" : "Closed"}</span>
              <span className="font-bold">{headline}</span>
              {reopens && <span className="font-semibold text-white/90">· reopens {reopens}</span>}
            </p>
            {closure.message && <p className="mt-0.5 line-clamp-2 text-white/90 sm:line-clamp-1">{closure.message}</p>}
            {upcoming && <p className="mt-0.5 text-[11px] font-medium text-white/85">Online orders are open until then.</p>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href="/#location"
            className="hidden items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-bold transition hover:bg-white/90 md:inline-flex"
            style={{ color: "#1F2A22" }}
          >
            Timings <ArrowRight className="size-3" aria-hidden />
          </Link>
          <button
            type="button"
            onClick={() => {
              setDismissedNow(true);
              try {
                sessionStorage.setItem(key, "1");
              } catch {
                // fine
              }
            }}
            aria-label="Dismiss notice"
            className="rounded-lg p-1.5 text-white/85 transition hover:bg-white/20 hover:text-white"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </div>
    </aside>
  );
}

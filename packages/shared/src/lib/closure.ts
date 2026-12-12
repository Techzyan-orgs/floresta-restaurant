/**
 * Dated closure notices (holidays, maintenance). Mirrors the database's
 * private.closure_in_effect (migration 0007), so the website and checkout agree:
 *   upcoming → banner announces the dates, ordering works as usual
 *   closed   → banner + ordering closed (starts_on … ends_on, inclusive, cafe timezone)
 *   none     → switched off, or the closure has ended (expires by itself)
 * A notice switched on without dates (older rows) counts as closed while it is on.
 */

export interface ClosureNotice {
  isActive: boolean;
  title?: string;
  message?: string;
  /** Optional wording; otherwise "reopens" is the day after endsOn */
  reopenText?: string;
  /** YYYY-MM-DD, inclusive */
  startsOn?: string;
  /** YYYY-MM-DD, inclusive */
  endsOn?: string;
}

export type ClosurePhase = "none" | "upcoming" | "closed";

/** "YYYY-MM-DD" for a moment in a timezone */
export function dateKey(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function closurePhase(c: ClosureNotice, now: Date, timeZone: string): ClosurePhase {
  if (!c.isActive) return "none";
  if (!c.startsOn && !c.endsOn) return "closed";
  const today = dateKey(now, timeZone);
  if (c.endsOn && today > c.endsOn) return "none";
  if (c.startsOn && today < c.startsOn) return "upcoming";
  return "closed";
}

const asDate = (key: string) => new Date(`${key}T12:00:00Z`); // midday UTC: the same calendar day everywhere
const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const weekdayDayMonth = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** "4–10 Dec", "28 Dec – 2 Jan", or "4 Dec" for a single day */
export function closureRange(c: ClosureNotice): string | null {
  if (!c.startsOn && !c.endsOn) return null;
  const s = c.startsOn ?? c.endsOn!;
  const e = c.endsOn ?? c.startsOn!;
  if (s === e) return dayMonth.format(asDate(s));
  const [sd, sm] = dayMonth.format(asDate(s)).split(" ");
  const ed = dayMonth.format(asDate(e));
  return ed.endsWith(` ${sm}`) ? `${sd}–${ed}` : `${dayMonth.format(asDate(s))} – ${ed}`;
}

/** "Thu, 11 Dec" (the day after the closure), or the admin's own wording */
export function reopensLabel(c: ClosureNotice): string | null {
  if (c.reopenText?.trim()) return c.reopenText.trim();
  if (!c.endsOn) return null;
  const next = asDate(c.endsOn);
  next.setUTCDate(next.getUTCDate() + 1);
  return weekdayDayMonth.format(next);
}

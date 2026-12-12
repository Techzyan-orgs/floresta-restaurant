import type { DayKey, OpeningHours } from "@shared/config/site";
import { closurePhase, dateKey, type ClosureNotice } from "@shared/lib/closure";
import { formatDayHours } from "@shared/lib/hours";

/** Bookings open up to this many days ahead (the database allows 6 months). */
export const BOOKING_MAX_DAYS = 180;

const DAY_KEYS: DayKey[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const at = (key: string) => new Date(`${key}T12:00:00Z`);
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** "HH:MM" now in the cafe's timezone */
function timeKey(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
}

/** "YYYY-MM-DD" a number of days after `key` */
export function addDays(key: string, days: number): string {
  const d = at(key);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Date/time shape, real calendar date, not in the past, not too far ahead. Returns an error message or null. */
export function validateBookingWhen(date: string, time: string, now: Date, timeZone: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return "Please choose a date and time.";
  if (at(date).toISOString().slice(0, 10) !== date) return "Please choose a valid date.";
  const today = dateKey(now, timeZone);
  if (date < today || (date === today && time <= timeKey(now, timeZone))) return "Please choose a time that hasn't passed.";
  if (date > addDays(today, BOOKING_MAX_DAYS)) return "Bookings open up to 6 months ahead. Please call us for later dates.";
  return null;
}

/**
 * Whether the cafe is open at that date and time (weekly hours, including
 * hours that run past midnight, and dated closures). Returns a message or null.
 */
export function bookingOutsideHours(
  date: string,
  time: string,
  hours: Record<DayKey, OpeningHours>,
  closure: ClosureNotice
): string | null {
  if (closure.isActive && (closure.startsOn || closure.endsOn) && closurePhase(closure, at(date), "UTC") === "closed") {
    return "We're closed on that day. Please pick another date.";
  }
  const t = minutes(time);
  const day = hours[DAY_KEYS[at(date).getUTCDay()]];
  const prev = hours[DAY_KEYS[at(addDays(date, -1)).getUTCDay()]];
  // Previous day's hours running past midnight
  if (prev.open && prev.close && minutes(prev.close) <= minutes(prev.open) && t < minutes(prev.close)) return null;
  if (day.open && day.close) {
    const o = minutes(day.open);
    const c = minutes(day.close);
    if (c > o ? t >= o && t < c : t >= o) return null;
    return `We're open ${formatDayHours(day)} that day. Please pick a time within opening hours.`;
  }
  return "We're closed that day. Please pick another date.";
}

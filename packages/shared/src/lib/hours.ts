import type { DayKey, OpeningHours } from "@shared/config/site";
import { formatTime } from "./format";

export const DAY_ORDER: DayKey[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export const DAY_LABEL: Record<DayKey, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

const WEEKDAY_TO_KEY: Record<string, DayKey> = {
  Mon: "mon",
  Tue: "tue",
  Wed: "wed",
  Thu: "thu",
  Fri: "fri",
  Sat: "sat",
  Sun: "sun",
};

export type OpenState = "open" | "closing-soon" | "closed";

export interface OpenStatus {
  state: OpenState;
  label: string;
  detail: string;
  today: DayKey;
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Current weekday + minutes past midnight in the cafe's timezone (not the browser's). */
function nowInZone(timezone: string, now: Date): { day: DayKey; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    day: WEEKDAY_TO_KEY[get("weekday")] ?? "mon",
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

/**
 * Open/closed status for the status pill. Must run in the browser (or with an
 * explicit `now`): server rendering can't know the visitor's current time
 * without making the page dynamic.
 */
export function getOpenStatus(
  hours: Record<DayKey, OpeningHours>,
  timezone: string,
  now: Date = new Date()
): OpenStatus {
  const { day, minutes } = nowInZone(timezone, now);
  const today = hours[day];
  const openNow = (closeAt: string, minutesLeft: number): OpenStatus => {
    const soon = minutesLeft <= 45;
    return {
      state: soon ? "closing-soon" : "open",
      label: soon ? "Closing soon" : "Open now",
      detail: `until ${formatTime(closeAt)}`,
      today: day,
    };
  };

  // Yesterday's hours running past midnight (same rule as the database's branch_open_state)
  const yesterday = hours[DAY_ORDER[(DAY_ORDER.indexOf(day) + 6) % 7]];
  if (yesterday.open && yesterday.close && toMinutes(yesterday.close) <= toMinutes(yesterday.open) && minutes < toMinutes(yesterday.close)) {
    return openNow(yesterday.close, toMinutes(yesterday.close) - minutes);
  }

  if (today.open && today.close) {
    const open = toMinutes(today.open);
    const close = toMinutes(today.close);
    if (close > open && minutes >= open && minutes < close) return openNow(today.close, close - minutes);
    if (close <= open && minutes >= open) return openNow(today.close, 24 * 60 - minutes + close);
    if (minutes < open) {
      return { state: "closed", label: "Closed", detail: `opens ${formatTime(today.open)}`, today: day };
    }
  }

  // Find the next day that opens
  const start = DAY_ORDER.indexOf(day);
  for (let i = 1; i <= 7; i++) {
    const next = DAY_ORDER[(start + i) % 7];
    const h = hours[next];
    if (h.open) {
      const when = i === 1 ? "tomorrow" : DAY_LABEL[next].slice(0, 3);
      return { state: "closed", label: "Closed", detail: `opens ${when} ${formatTime(h.open)}`, today: day };
    }
  }
  return { state: "closed", label: "Closed", detail: "", today: day };
}

/** Consecutive days with identical hours, e.g. [{ days: "Mon – Thu", hours: "8 am – 10:30 pm" }] */
export function groupHours(hours: Record<DayKey, OpeningHours>): { days: string; hours: string }[] {
  const short = (d: DayKey) => DAY_LABEL[d].slice(0, 3);
  const groups: { from: DayKey; to: DayKey; hours: string }[] = [];
  for (const day of DAY_ORDER) {
    const text = formatDayHours(hours[day]);
    const last = groups.at(-1);
    if (last && last.hours === text) last.to = day;
    else groups.push({ from: day, to: day, hours: text });
  }
  return groups.map((g) => ({
    days: g.from === g.to ? short(g.from) : `${short(g.from)} – ${short(g.to)}`,
    hours: g.hours,
  }));
}

/** "8 am – 10:30 pm" or "Closed" */
export function formatDayHours(h: OpeningHours): string {
  return h.open && h.close ? `${formatTime(h.open)} – ${formatTime(h.close)}` : "Closed";
}

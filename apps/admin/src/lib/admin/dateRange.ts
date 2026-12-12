import { istDateKey } from "./types";

/** Date-range choices shared by Orders and Analytics. All dates are Indian (IST) calendar days. */
export type RangePreset = "today" | "yesterday" | "7d" | "1m" | "3m" | "6m" | "1y" | "all" | "custom";

export const RANGE_LABEL: Record<RangePreset, string> = {
  today: "Today",
  yesterday: "Yesterday",
  "7d": "Last 7 days",
  "1m": "Last 1 month",
  "3m": "Last 3 months",
  "6m": "Last 6 months",
  "1y": "Last 1 year",
  all: "All time",
  custom: "Custom dates…",
};

export interface CustomRange {
  /** "YYYY-MM-DD", inclusive */
  from: string;
  /** "YYYY-MM-DD", inclusive */
  to: string;
}

/** from inclusive, to exclusive; null = open-ended. */
export interface Bounds {
  from: Date | null;
  to: Date | null;
  /** First and last IST day covered (last = today when open-ended); fromKey null for "all time" */
  fromKey: string | null;
  toKey: string;
}

const KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Midnight IST at the start of the given "YYYY-MM-DD". */
export const istStartOf = (key: string) => new Date(`${key}T00:00:00+05:30`);

export function addDaysKey(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Same day N months earlier/later, clamped to the month's last day (31 Mar − 1 month = 28/29 Feb). */
export function addMonthsKey(key: string, months: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

/**
 * The time window for a preset. "Last 1 month" on 9 Dec = 9 Nov to today.
 * Returns an error string for a custom range that is incomplete or back to front.
 */
export function rangeBounds(preset: RangePreset, custom: CustomRange, today: string = istDateKey(new Date())): Bounds | string {
  const upToToday = (fromKey: string | null): Bounds => ({ from: fromKey ? istStartOf(fromKey) : null, to: null, fromKey, toKey: today });
  switch (preset) {
    case "today":
      return upToToday(today);
    case "yesterday": {
      const y = addDaysKey(today, -1);
      return { from: istStartOf(y), to: istStartOf(today), fromKey: y, toKey: y };
    }
    case "7d":
      return upToToday(addDaysKey(today, -6));
    case "1m":
      return upToToday(addMonthsKey(today, -1));
    case "3m":
      return upToToday(addMonthsKey(today, -3));
    case "6m":
      return upToToday(addMonthsKey(today, -6));
    case "1y":
      return upToToday(addMonthsKey(today, -12));
    case "all":
      return upToToday(null);
    case "custom": {
      if (!KEY.test(custom.from) || !KEY.test(custom.to)) return "Choose both a start and an end date.";
      if (custom.to < custom.from) return "The end date can't be before the start date.";
      return { from: istStartOf(custom.from), to: istStartOf(addDaysKey(custom.to, 1)), fromKey: custom.from, toKey: custom.to };
    }
  }
}

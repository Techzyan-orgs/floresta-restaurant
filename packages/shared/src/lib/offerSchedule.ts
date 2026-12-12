/**
 * Repeating offers ("every weekend, 6 pm – 10 pm"), in India time. The same rule
 * as the database's private.offer_applies_at (migration 0018), which is what
 * actually accepts or rejects a coupon; this copy only drives the website banner
 * and the admin list.
 */

export interface OfferSchedule {
  /** ISO weekdays, 1 = Monday … 7 = Sunday; null = not repeating by day */
  repeatDays: number[] | null;
  /** "HH:MM" (or "HH:MM:SS"); both null = all day */
  dailyFrom: string | null;
  dailyTo: string | null;
}

const IST = 330 * 60_000;
const DAY = 86_400_000;
const SHORT = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const WEEKDAYS: { iso: number; short: string }[] = [
  1, 2, 3, 4, 5, 6, 7,
].map((iso) => ({ iso, short: SHORT[iso] }));

export const isRepeating = (s: OfferSchedule) =>
  !!(s.repeatDays?.length || s.dailyFrom);

const minutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

/** "6 pm", "6:30 pm", "12 am" */
export function timeLabel(t: string): string {
  const total = minutes(t);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}

function joinList(items: string[]): string {
  return items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} & ${items.at(-1)}`;
}

/** "Every day, 6 pm – 10 pm", "Every weekend (Sat & Sun)", "Every Mon, Wed & Fri" … or null for a one-off offer. */
export function describeSchedule(s: OfferSchedule): string | null {
  if (!isRepeating(s)) return null;
  const days = [...new Set(s.repeatDays ?? [1, 2, 3, 4, 5, 6, 7])].sort(
    (a, b) => a - b,
  );
  const key = days.join("");
  const dayText =
    key === "1234567"
      ? "Every day"
      : key === "67"
        ? "Every weekend (Sat & Sun)"
        : key === "12345"
          ? "Every weekday (Mon–Fri)"
          : `Every ${joinList(days.map((d) => SHORT[d]))}`;
  return s.dailyFrom && s.dailyTo
    ? `${dayText}, ${timeLabel(s.dailyFrom)} – ${timeLabel(s.dailyTo)}`
    : dayText;
}

/** Start of the India-time calendar day containing ms. */
const istDayStart = (ms: number) => Math.floor((ms + IST) / DAY) * DAY - IST;
const isoDow = (dayStart: number) => new Date(dayStart + IST).getUTCDay() || 7;

/**
 * Where the offer stands at `now`: open (applies now) until `at`, or closed until
 * it next opens at `at`. null = it won't apply again before the campaign ends.
 * Works for one-off offers too (one window: starts → ends).
 */
export function offerWindow(
  s: OfferSchedule,
  startsAt: number,
  endsAt: number,
  now: number,
): { open: boolean; at: number } | null {
  if (now >= endsAt) return null;
  if (!isRepeating(s))
    return now < startsAt
      ? { open: false, at: startsAt }
      : { open: true, at: endsAt };

  const days = new Set(s.repeatDays ?? [1, 2, 3, 4, 5, 6, 7]);
  const from = s.dailyFrom ? minutes(s.dailyFrom) * 60_000 : 0;
  const to = s.dailyTo ? minutes(s.dailyTo) * 60_000 : DAY;
  // Windows over the next two weeks from whichever is later, now or the campaign start; touching windows merge
  const windows: [number, number][] = [];
  const first = istDayStart(Math.max(now, startsAt));
  for (let d = first; d < first + 15 * DAY && d < endsAt; d += DAY) {
    if (!days.has(isoDow(d))) continue;
    const a = Math.max(d + from, startsAt);
    const b = Math.min(d + to, endsAt);
    if (b <= a) continue;
    const last = windows.at(-1);
    if (last && last[1] >= a) last[1] = Math.max(last[1], b);
    else windows.push([a, b]);
  }
  for (const [a, b] of windows) {
    if (now < a) return { open: false, at: a };
    if (now < b) return { open: true, at: b };
  }
  return null;
}

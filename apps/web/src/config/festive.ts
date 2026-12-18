/**
 * Christmas & New Year campaign: the homepage's #christmas section and the
 * footer link. The dates roll over by themselves every year (25 Nov → 1 Jan,
 * IST); change the wording or categories here.
 */
export const christmasCopy = {
  /** Occasion name pre-selected in the booking form */
  bookingOccasion: "Christmas / New Year party",
  /** Menu categories the "festive picks" are drawn from (one dish each) */
  pickCategories: ["tandoor-chicken", "biriyani", "main-course-chicken", "tandoor-veg", "mocktail", "ice-cream"],
} as const;

export interface ChristmasDate {
  key: string;
  label: string;
  /** The four big days (Christmas Eve and Day, New Year's Eve and Day): highlighted, booked by name */
  highlight: boolean;
}

/** Every day of Christmas week, Christmas Eve to New Year's Day (24 Dec → 1 Jan) */
function christmasWeek(year: number): ChristmasDate[] {
  const named: Record<string, string> = {
    [`${year}-12-24`]: "Christmas Eve",
    [`${year}-12-25`]: "Christmas Day",
    [`${year}-12-31`]: "New Year's Eve",
    [`${year + 1}-01-01`]: "New Year's Day",
  };
  const keys = [24, 25, 26, 27, 28, 29, 30, 31].map((d) => `${year}-12-${d}`).concat(`${year + 1}-01-01`);
  return keys.map((key) => ({ key, label: named[key] ?? "Christmas week", highlight: key in named }));
}

/** The campaign for the season that starts in November of `year`. */
export function christmasCampaign(year: number) {
  return {
    ...christmasCopy,
    year,
    /** The Christmas section and footer link show between these dates (inclusive, IST) */
    showFrom: `${year}-11-25`,
    showUntil: `${year + 1}-01-01`,
    /** The days on the banner's calendar: the whole of Christmas week */
    dates: christmasWeek(year),
  };
}

export type ChristmasCampaign = ReturnType<typeof christmasCampaign>;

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
  note: string;
}

/** The campaign for the season that starts in November of `year`. */
export function christmasCampaign(year: number) {
  return {
    ...christmasCopy,
    year,
    /** The Christmas section and footer link show between these dates (inclusive, IST) */
    showFrom: `${year}-11-25`,
    showUntil: `${year + 1}-01-01`,
    /** Days the page talks about */
    dates: [
      { key: `${year}-12-24`, label: "Christmas Eve", note: "Dinner under the fairy lights" },
      { key: `${year}-12-25`, label: "Christmas Day", note: "Lunch or dinner with the family" },
      { key: `${year}-12-31`, label: "New Year's Eve", note: "See the year out in the forest" },
      { key: `${year + 1}-01-01`, label: "New Year's Day", note: "A relaxed first meal of the year" },
    ] as ChristmasDate[],
  };
}

export type ChristmasCampaign = ReturnType<typeof christmasCampaign>;

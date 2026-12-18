import { cacheLife } from "next/cache";
import { christmasCampaign, type ChristmasCampaign } from "@/config/festive";
import { site } from "@shared/config/site";

const todayKey = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: site.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/** Which campaign applies on a day ("YYYY-MM-DD", IST), and whether it is showing. Pure, for tests. */
export function seasonFor(today: string): { phase: "before" | "during" | "after"; campaign: ChristmasCampaign; today: string } {
  const year = Number(today.slice(0, 4));
  // 1 January still belongs to the season that started the previous November
  const campaign = christmasCampaign(today <= `${year}-01-01` ? year - 1 : year);
  const phase = today < campaign.showFrom ? "before" : today > campaign.showUntil ? "after" : "during";
  return { phase, campaign, today };
}

/**
 * The Christmas campaign window (IST). Cached for an hour, so pages stay
 * prerendered and still switch on and off by themselves, every year.
 */
export async function christmasSeason(): Promise<{ phase: "before" | "during" | "after"; campaign: ChristmasCampaign; today: string }> {
  "use cache";
  cacheLife("hours");
  return seasonFor(todayKey());
}

const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "UTC" });
const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", timeZone: "UTC" });
const at = (key: string) => new Date(`${key}T12:00:00Z`);

/** "Thursday" for "2026-12-24" */
export const weekdayOf = (key: string) => weekday.format(at(key));
/** "24 December" for "2026-12-24" */
export const dayMonthOf = (key: string) => dayMonth.format(at(key));
/** "thu" for "2026-12-24" (to look up opening hours) */
export const dayKeyOf = (key: string) => (["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const)[at(key).getUTCDay()];

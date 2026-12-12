import { describe, expect, it } from "vitest";
import { describeSchedule, offerWindow } from "@shared/lib/offerSchedule";

const ist = (s: string) => new Date(`${s}+05:30`).getTime();
const campaign = { startsAt: ist("2026-12-01T00:00:00"), endsAt: ist("2027-01-31T00:00:00") };
const at = (s: Parameters<typeof offerWindow>[0], now: string) => offerWindow(s, campaign.startsAt, campaign.endsAt, ist(now));

describe("describeSchedule", () => {
  it("names common patterns", () => {
    expect(describeSchedule({ repeatDays: [6, 7], dailyFrom: null, dailyTo: null })).toBe("Every weekend (Sat & Sun)");
    expect(describeSchedule({ repeatDays: [1, 2, 3, 4, 5, 6, 7], dailyFrom: "18:00", dailyTo: "22:00" })).toBe("Every day, 6 pm – 10 pm");
    expect(describeSchedule({ repeatDays: [5, 1, 3], dailyFrom: "18:30:00", dailyTo: "23:59" })).toBe("Every Mon, Wed & Fri, 6:30 pm – 11:59 pm");
    expect(describeSchedule({ repeatDays: null, dailyFrom: null, dailyTo: null })).toBeNull();
  });
});

describe("offerWindow", () => {
  const evenings = { repeatDays: [1, 2, 3, 4, 5, 6, 7], dailyFrom: "18:00", dailyTo: "22:00" };
  it("every day 6–10 pm", () => {
    expect(at(evenings, "2026-12-09T17:00:00")).toEqual({ open: false, at: ist("2026-12-09T18:00:00") });
    expect(at(evenings, "2026-12-09T19:00:00")).toEqual({ open: true, at: ist("2026-12-09T22:00:00") });
    expect(at(evenings, "2026-12-09T22:30:00")).toEqual({ open: false, at: ist("2026-12-10T18:00:00") });
  });

  it("whole weekend merges Saturday and Sunday", () => {
    const weekend = { repeatDays: [6, 7], dailyFrom: null, dailyTo: null };
    // Wed 9 Dec 2026 → Sat 12 Dec
    expect(at(weekend, "2026-12-09T12:00:00")).toEqual({ open: false, at: ist("2026-12-12T00:00:00") });
    expect(at(weekend, "2026-12-12T10:00:00")).toEqual({ open: true, at: ist("2026-12-14T00:00:00") });
  });

  it("stays inside the campaign dates", () => {
    expect(offerWindow(evenings, campaign.startsAt, campaign.endsAt, ist("2027-02-01T19:00:00"))).toBeNull();
    expect(offerWindow(evenings, campaign.startsAt, campaign.endsAt, ist("2026-11-20T19:00:00"))).toEqual({ open: false, at: ist("2026-12-01T18:00:00") });
  });
});

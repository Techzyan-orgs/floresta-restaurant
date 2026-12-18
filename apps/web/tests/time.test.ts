import { describe, expect, it } from "vitest";
import type { DayKey, OpeningHours } from "@shared/config/site";
import { bookingOutsideHours, validateBookingWhen } from "@/lib/booking";
import { closurePhase } from "@shared/lib/closure";
import { seasonFor } from "@/lib/festive";
import { getOpenStatus, groupHours } from "@shared/lib/hours";

const TZ = "Asia/Kolkata";
const daily = (open: string | null, close: string | null) =>
  Object.fromEntries((["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as DayKey[]).map((d) => [d, { open, close }])) as Record<DayKey, OpeningHours>;
/** A moment given as IST wall-clock time */
const ist = (s: string) => new Date(`${s}+05:30`);

describe("getOpenStatus", () => {
  const hours = daily("11:00", "23:00");
  it("is open during hours, closing soon near the end, closed after", () => {
    expect(getOpenStatus(hours, TZ, ist("2026-12-07T12:00:00")).state).toBe("open");
    expect(getOpenStatus(hours, TZ, ist("2026-12-07T22:30:00")).state).toBe("closing-soon");
    expect(getOpenStatus(hours, TZ, ist("2026-12-07T23:30:00"))).toMatchObject({ state: "closed", detail: "opens tomorrow 11 am" });
  });
  it("handles hours that run past midnight", () => {
    const late = daily("18:00", "02:00");
    expect(getOpenStatus(late, TZ, ist("2026-12-08T01:30:00")).state).toBe("closing-soon");
    expect(getOpenStatus(late, TZ, ist("2026-12-08T03:00:00")).state).toBe("closed");
  });
});

describe("groupHours", () => {
  it("collapses identical days and keeps different ones apart", () => {
    expect(groupHours(daily("11:00", "23:00"))).toEqual([{ days: "Mon – Sun", hours: "11 am – 11 pm" }]);
    expect(groupHours({ ...daily("11:00", "23:00"), mon: { open: null, close: null } })[0]).toEqual({ days: "Mon", hours: "Closed" });
  });
});

describe("closurePhase", () => {
  const c = { isActive: true, startsOn: "2026-12-10", endsOn: "2026-12-12" };
  it("is upcoming before, closed during (inclusive), none after", () => {
    expect(closurePhase(c, ist("2026-12-09T23:59:00"), TZ)).toBe("upcoming");
    expect(closurePhase(c, ist("2026-12-10T00:01:00"), TZ)).toBe("closed");
    expect(closurePhase(c, ist("2026-12-12T23:00:00"), TZ)).toBe("closed");
    expect(closurePhase(c, ist("2026-12-13T00:01:00"), TZ)).toBe("none");
    expect(closurePhase({ ...c, isActive: false }, ist("2026-12-11T12:00:00"), TZ)).toBe("none");
  });
});

describe("bookings", () => {
  const now = ist("2026-12-05T18:00:00");
  it("rejects past, malformed and too-far dates", () => {
    expect(validateBookingWhen("2026-12-05", "17:00", now, TZ)).toMatch(/passed/);
    expect(validateBookingWhen("2026-12-05", "19:00", now, TZ)).toBeNull();
    expect(validateBookingWhen("2026-02-30", "19:00", now, TZ)).toMatch(/valid date/);
    expect(validateBookingWhen("2026-12-06", "25:00", now, TZ)).toMatch(/date and time/);
    expect(validateBookingWhen("2027-12-06", "19:00", now, TZ)).toMatch(/6 months/);
  });
  it("checks opening hours, closed days and dated closures", () => {
    const hours = { ...daily("11:00", "23:00"), mon: { open: null, close: null } };
    const none = { isActive: false };
    expect(bookingOutsideHours("2026-12-08", "20:00", hours, none)).toBeNull(); // Tuesday
    expect(bookingOutsideHours("2026-12-08", "10:00", hours, none)).toMatch(/open 11 am – 11 pm/);
    expect(bookingOutsideHours("2026-12-07", "20:00", hours, none)).toMatch(/closed that day/); // Monday
    expect(bookingOutsideHours("2026-12-08", "20:00", hours, { isActive: true, startsOn: "2026-12-08", endsOn: "2026-12-09" })).toMatch(/closed on that day/);
    // 01:00 on Wednesday belongs to Tuesday's late hours
    expect(bookingOutsideHours("2026-12-09", "01:00", { ...hours, tue: { open: "18:00", close: "02:00" } }, none)).toBeNull();
  });
});

describe("seasonFor (Christmas campaign rolls over every year)", () => {
  it.each([
    ["2026-11-24", "before", 2026],
    ["2026-11-25", "during", 2026],
    ["2026-12-31", "during", 2026],
    ["2027-01-01", "during", 2026],
    ["2027-01-02", "before", 2027],
    ["2027-11-30", "during", 2027],
  ])("%s → %s (%i season)", (today, phase, year) => {
    const s = seasonFor(today);
    expect(s.phase).toBe(phase);
    expect(s.campaign.year).toBe(year);
  });
});

describe("Christmas week calendar", () => {
  it("lists every day from Christmas Eve to New Year's Day, the four big days highlighted", () => {
    const { campaign, today } = seasonFor("2026-12-18");
    expect(today).toBe("2026-12-18");
    expect(campaign.dates.map((d) => d.key)).toEqual([
      "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01",
    ]);
    expect(campaign.dates.filter((d) => d.highlight).map((d) => d.label)).toEqual(["Christmas Eve", "Christmas Day", "New Year's Eve", "New Year's Day"]);
    expect(campaign.dates[3].label).toBe("Christmas week");
  });
});

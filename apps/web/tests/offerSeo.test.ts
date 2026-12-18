import { describe, expect, it } from "vitest";
import { offerSeoLine, restaurantJsonLd } from "@/lib/seo";
import type { ActiveOffer } from "@/lib/server/storefront";

const base: ActiveOffer = {
  id: "o1",
  tagline: "Limited-time special",
  discountLabel: "20% OFF",
  title: "Weekend Feast",
  description: "On the whole menu.",
  discountType: "percentage",
  discountValue: 20,
  startsAt: "2026-12-10T05:30:00.000Z",
  endsAt: "2026-12-24T18:00:00.000Z",
  upcomingAtRender: false,
  schedule: { repeatDays: null, dailyFrom: null, dailyTo: null },
  openAtRender: true,
  ctaText: "Order now",
  ctaHref: "#menu",
  autoApply: true,
};

describe("special offer in SEO", () => {
  it("leads with a running offer and its end date (India time)", () => {
    expect(offerSeoLine(base)).toBe("Now on: Weekend Feast, 20% OFF till 24 Dec.");
  });
  it("announces an upcoming offer with its start date and code", () => {
    expect(offerSeoLine({ ...base, upcomingAtRender: true, couponCode: "FOREST20" })).toBe(
      "Coming soon: Weekend Feast, 20% OFF from 10 Dec. Use code FOREST20.",
    );
  });
  it("names the days of a repeating offer", () => {
    expect(offerSeoLine({ ...base, schedule: { repeatDays: [6, 7], dailyFrom: null, dailyTo: null } })).toBe(
      "Now on: Weekend Feast, 20% OFF every weekend (Sat & Sun).",
    );
  });
  it("says nothing without an offer", () => {
    expect(offerSeoLine(null)).toBeNull();
  });
  it("adds the offer to the restaurant markup only when there is one", () => {
    const menu = { items: [], categories: [], source: "database" } as never;
    expect(restaurantJsonLd(menu)).not.toHaveProperty("makesOffer");
    const ld = restaurantJsonLd(menu, undefined, base) as { makesOffer: { name: string; validThrough: string }[] };
    expect(ld.makesOffer[0]).toMatchObject({ name: "Weekend Feast", validThrough: base.endsAt });
  });
});

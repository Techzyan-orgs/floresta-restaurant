import { describe, expect, it } from "vitest";
import { addMonthsKey, rangeBounds, type Bounds } from "@/lib/admin/dateRange";

const today = "2026-12-09";
const none = { from: "", to: "" };
const ok = (v: Bounds | string) => {
  if (typeof v === "string") throw new Error(v);
  return v;
};

describe("rangeBounds", () => {
  it("counts months back from today in India time", () => {
    expect(ok(rangeBounds("1m", none, today)).fromKey).toBe("2026-11-09");
    expect(ok(rangeBounds("3m", none, today)).fromKey).toBe("2026-09-09");
    expect(ok(rangeBounds("6m", none, today)).fromKey).toBe("2026-06-09");
    expect(ok(rangeBounds("1y", none, today)).fromKey).toBe("2025-12-09");
    expect(ok(rangeBounds("1m", none, today)).from?.toISOString()).toBe("2026-11-08T18:30:00.000Z");
  });

  it("clamps to the end of shorter months", () => {
    expect(addMonthsKey("2027-03-31", -1)).toBe("2027-02-28");
    expect(addMonthsKey("2028-03-31", -1)).toBe("2028-02-29");
  });

  it("all time has no start; yesterday is one whole day", () => {
    const all = ok(rangeBounds("all", none, today));
    expect(all.from).toBeNull();
    expect(all.to).toBeNull();
    const y = ok(rangeBounds("yesterday", none, today));
    expect([y.fromKey, y.toKey]).toEqual(["2026-12-08", "2026-12-08"]);
  });

  it("custom ranges include the end day and reject bad input", () => {
    const c = ok(rangeBounds("custom", { from: "2026-12-01", to: "2026-12-05" }, today));
    expect(c.from?.toISOString()).toBe("2026-11-30T18:30:00.000Z");
    expect(c.to?.toISOString()).toBe("2026-12-05T18:30:00.000Z");
    expect(typeof rangeBounds("custom", { from: "2026-12-05", to: "2026-12-01" }, today)).toBe("string");
    expect(typeof rangeBounds("custom", { from: "", to: "2026-12-01" }, today)).toBe("string");
  });
});

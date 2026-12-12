import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/admin/csv";

describe("toCsv", () => {
  it("neutralises spreadsheet formulas and quotes separators", () => {
    expect(toCsv(["a"], [["=HYPERLINK(1)"], ["\tcmd"], ["-12.5"], ['say "hi", ok']])).toBe('a\r\n\'=HYPERLINK(1)\r\n\'\tcmd\r\n-12.5\r\n"say ""hi"", ok"');
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signRevalidation, verifyRevalidation } from "@shared/lib/server/revalidateSignature";

const now = Date.UTC(2026, 11, 10, 10, 0, 0);

beforeEach(() => vi.stubEnv("REVALIDATE_SECRET", "s".repeat(40)));
afterEach(() => vi.unstubAllEnvs());

describe("signed cache refresh", () => {
  it("accepts a genuine request", () => {
    const signed = signRevalidation(["menu", "offers"], now)!;
    expect(verifyRevalidation(signed.header, JSON.parse(signed.body).tags, now)).toEqual(["menu", "offers"]);
  });

  it("rejects changed tags, a wrong secret, and a forged or missing signature", () => {
    const signed = signRevalidation(["menu"], now)!;
    expect(verifyRevalidation(signed.header, ["storefront"], now)).toBeNull();
    expect(verifyRevalidation(signed.header.replace(/v1=./, "v1=0"), ["menu"], now)).toBeNull();
    expect(verifyRevalidation(null, ["menu"], now)).toBeNull();
    vi.stubEnv("REVALIDATE_SECRET", "t".repeat(40));
    expect(verifyRevalidation(signed.header, ["menu"], now)).toBeNull();
  });

  it("rejects old or future timestamps (5-minute window)", () => {
    const signed = signRevalidation(["menu"], now)!;
    expect(verifyRevalidation(signed.header, ["menu"], now + 4 * 60_000)).toEqual(["menu"]);
    expect(verifyRevalidation(signed.header, ["menu"], now + 6 * 60_000)).toBeNull();
    expect(verifyRevalidation(signed.header, ["menu"], now - 6 * 60_000)).toBeNull();
  });

  it("only knows the three cache tags", () => {
    const signed = signRevalidation(["menu"], now)!;
    expect(verifyRevalidation(signed.header, ["menu", "secrets"], now)).toBeNull();
    expect(verifyRevalidation(signed.header, "menu", now)).toBeNull();
    expect(verifyRevalidation(signed.header, [], now)).toBeNull();
  });

  it("does nothing without a long enough secret", () => {
    vi.stubEnv("REVALIDATE_SECRET", "short");
    expect(signRevalidation(["menu"], now)).toBeNull();
  });
});

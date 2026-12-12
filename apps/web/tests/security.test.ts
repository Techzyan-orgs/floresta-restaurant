import { afterEach, describe, expect, it, vi } from "vitest";
import { checkEnvironment } from "@/lib/server/env";
import { clientIp, isCrossSite, readJsonObject, verifyTurnstile } from "@shared/lib/server/security";

const req = (headers: Record<string, string>, body?: string) => new Request("https://floresta.test/api/orders", { method: "POST", headers, body });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("clientIp", () => {
  it("on Vercel trusts x-real-ip", () => {
    vi.stubEnv("VERCEL", "1");
    expect(clientIp(req({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "1.1.1.1" }))).toBe("203.0.113.7");
  });
  it("elsewhere uses the LAST x-forwarded-for entry (the one our proxy added), not the spoofable first", () => {
    vi.stubEnv("VERCEL", "");
    expect(clientIp(req({ "x-forwarded-for": "6.6.6.6, 198.51.100.4" }))).toBe("198.51.100.4");
  });
  it("uses TRUSTED_IP_HEADER when configured and ignores junk", () => {
    vi.stubEnv("TRUSTED_IP_HEADER", "cf-connecting-ip");
    expect(clientIp(req({ "cf-connecting-ip": "2001:db8::1", "x-real-ip": "1.2.3.4" }))).toBe("2001:db8::1");
    expect(clientIp(req({ "cf-connecting-ip": "not-an-ip" }))).toBeNull();
  });
});

describe("isCrossSite", () => {
  it("blocks other origins and allows this host and ALLOWED_ORIGINS", () => {
    expect(isCrossSite(req({ origin: "https://evil.example", host: "floresta.test" }))).toBe(true);
    expect(isCrossSite(req({ origin: "https://floresta.test", host: "floresta.test" }))).toBe(false);
    vi.stubEnv("ALLOWED_ORIGINS", "https://www.floresta.test");
    expect(isCrossSite(req({ origin: "https://www.floresta.test", host: "floresta.test" }))).toBe(false);
  });
});

describe("readJsonObject", () => {
  it("accepts a JSON object", async () => {
    expect(await readJsonObject(req({ "content-type": "application/json" }, '{"a":1}'), 100)).toEqual({ body: { a: 1 } });
  });
  it.each(["null", "1", "[]", '"x"', "{bad"])("rejects %s with 400 (no crash)", async (body) => {
    expect(await readJsonObject(req({}, body), 100)).toEqual({ status: 400, error: "Invalid request." });
  });
  it("rejects oversized bodies with 413, by header or by actual size", async () => {
    expect(await readJsonObject(req({ "content-length": "5000" }, "{}"), 100)).toMatchObject({ status: 413 });
    expect(await readJsonObject(req({}, JSON.stringify({ a: "x".repeat(500) })), 100)).toMatchObject({ status: 413 });
  });
});

describe("verifyTurnstile", () => {
  it("passes in development without keys", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    expect(await verifyTurnstile(undefined, null, "checkout")).toBe("ok");
  });
  it("fails CLOSED in production without keys, unless explicitly disabled", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    expect(await verifyTurnstile(undefined, null, "checkout")).toBe("unconfigured");
    vi.stubEnv("TURNSTILE_DISABLED", "true");
    expect(await verifyTurnstile(undefined, null, "checkout")).toBe("ok");
  });
  it("rejects a missing token and a token solved for another form", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
    expect(await verifyTurnstile(undefined, null, "checkout")).toBe("failed");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ success: true, action: "optin" })));
    expect(await verifyTurnstile("x".repeat(40), "1.2.3.4", "checkout")).toBe("failed");
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true, action: "checkout" })));
    expect(await verifyTurnstile("x".repeat(40), "1.2.3.4", "checkout")).toBe("ok");
    fetchMock.mockRestore();
  });
});

describe("checkEnvironment", () => {
  it("flags a service-role key, missing alerts and missing Turnstile in production", () => {
    const fakeServiceKey = `x.${Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url")}.y`;
    const problems = checkEnvironment({ NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_ANON_KEY: fakeServiceKey } as NodeJS.ProcessEnv);
    const text = problems.map((p) => p.message).join("\n");
    expect(text).toMatch(/service_role/);
    expect(text).toMatch(/new-order alert/);
    expect(text).toMatch(/Turnstile keys are missing/);
    expect(problems.some((p) => p.level === "error")).toBe(true);
  });
});


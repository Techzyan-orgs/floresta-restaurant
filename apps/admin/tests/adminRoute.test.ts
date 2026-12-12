import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { adminGet, adminPost } from "@/lib/server/adminRoute";
import { SESSION_COOKIE, sealSession, type AdminSession } from "@/lib/server/session";

const ORIGIN = "https://admin.floresta.test";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-for-tests-0123456789");
  vi.stubEnv("NEXT_PUBLIC_CAFE_ID", "0a000000-0000-4000-8000-000000000001");
  vi.stubEnv("ADMIN_SESSION_SECRET", "a".repeat(40));
  vi.stubEnv("TENANT_DATABASE_URL", "");
});
afterEach(() => vi.unstubAllEnvs());

const session = (over: Partial<AdminSession> = {}): AdminSession => ({
  v: 1,
  at: "h.p.s",
  exp: Date.now() / 1000 + 3600,
  rt: "refresh",
  uid: "0a000000-0000-4000-8000-0000000000e1",
  email: "owner@test.local",
  mfaPending: false,
  factorId: null,
  recoveryUntil: null,
  iat: Date.now(),
  seen: Date.now(),
  lockedAt: null,
  ...over,
});

function req(method: "GET" | "POST", opts: { origin?: string | null; fetchSite?: string; type?: string; cookie?: string; body?: unknown } = {}) {
  const headers = new Headers({ host: "admin.floresta.test" });
  if (opts.origin !== null) headers.set("origin", opts.origin ?? ORIGIN);
  if (opts.fetchSite) headers.set("sec-fetch-site", opts.fetchSite);
  if (method === "POST") headers.set("content-type", opts.type ?? "application/json");
  if (opts.cookie) headers.set("cookie", `${SESSION_COOKIE}=${opts.cookie}`);
  return new NextRequest(`${ORIGIN}/api/admin/test`, { method, headers, body: method === "POST" ? JSON.stringify(opts.body ?? {}) : undefined });
}

const handler = vi.fn(async () => ({ ok: true }));
const memberPost = adminPost({ input: z.strictObject({}) }, handler);
const memberGet = adminGet({}, handler);
const publicPost = adminPost({ access: "public", input: z.strictObject({ email: z.email() }) }, handler);

describe("adminRoute: refuses before any handler runs", () => {
  beforeEach(() => handler.mockClear());

  it("is unavailable until the portal is configured", async () => {
    vi.stubEnv("ADMIN_SESSION_SECRET", "");
    const res = await memberGet(req("GET"));
    expect(res.status).toBe(503);
  });

  it("blocks writes without an Origin, from another origin, or without a JSON body", async () => {
    expect((await memberPost(req("POST", { origin: null }))).status).toBe(403);
    expect((await memberPost(req("POST", { origin: "https://evil.example" }))).status).toBe(403);
    expect((await memberPost(req("POST", { type: "text/plain" }))).status).toBe(415);
    expect((await memberPost(req("POST", { type: "application/x-www-form-urlencoded" }))).status).toBe(415);
    expect(handler).not.toHaveBeenCalled();
  });

  it("blocks cross-site reads", async () => {
    expect((await memberGet(req("GET", { fetchSite: "cross-site" }))).status).toBe(403);
    expect((await memberGet(req("GET", { fetchSite: "same-site" }))).status).toBe(403);
  });

  it("needs a session, and drops a tampered one", async () => {
    const none = await memberGet(req("GET"));
    expect(none.status).toBe(401);
    expect(((await none.json()) as { code: string }).code).toBe("SIGNED_OUT");
    const tampered = await memberGet(req("GET", { cookie: sealSession(session()).slice(0, -3) + "AAA" }));
    expect(tampered.status).toBe(401);
    expect(tampered.headers.get("set-cookie")).toMatch(new RegExp(`${SESSION_COOKIE}=;`));
    expect(handler).not.toHaveBeenCalled();
  });

  it("keeps a session waiting for its two-step code out of member routes", async () => {
    const res = await memberGet(req("GET", { cookie: sealSession(session({ mfaPending: true, factorId: "f" })) }));
    expect(res.status).toBe(401);
    expect(((await res.json()) as { code: string }).code).toBe("MFA_REQUIRED");
  });

  it("refuses a locked session (idle too long) and remembers the lock", async () => {
    const idle = session({ seen: Date.now() - 61 * 60_000 });
    const res = await memberGet(req("GET", { cookie: sealSession(idle) }));
    expect(res.status).toBe(423);
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly/i);
    expect(handler).not.toHaveBeenCalled();
  });

  it("ends a session past its absolute lifetime", async () => {
    const old = session({ iat: Date.now() - 13 * 3_600_000 });
    const res = await memberGet(req("GET", { cookie: sealSession(old) }));
    expect(res.status).toBe(401);
  });

  it("validates input strictly on public routes", async () => {
    expect((await publicPost(req("POST", { body: { email: "nope" } }))).status).toBe(400);
    expect((await publicPost(req("POST", { body: { email: "a@b.co", extra: 1 } }))).status).toBe(400);
    expect((await publicPost(req("POST", { body: { email: "a@b.co" } }))).status).toBe(200);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("never lets responses be cached", async () => {
    const res = await publicPost(req("POST", { body: { email: "a@b.co" } }));
    expect(res.headers.get("cache-control")).toMatch(/no-store/);
  });
});

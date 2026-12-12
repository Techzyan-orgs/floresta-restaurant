import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieOptions, sealSession, sessionExpired, unsealSession, withIdleLock, type AdminSession } from "@/lib/server/session";

const SECRET = "a".repeat(40);
const now = Date.UTC(2026, 11, 10, 10, 0, 0);

const session = (over: Partial<AdminSession> = {}): AdminSession => ({
  v: 1,
  at: "header.payload.signature",
  exp: now / 1000 + 3600,
  rt: "refresh-token-1",
  uid: "0a000000-0000-4000-8000-0000000000e1",
  email: "owner@test.local",
  mfaPending: false,
  factorId: null,
  recoveryUntil: null,
  iat: now,
  seen: now,
  lockedAt: null,
  ...over,
});

beforeEach(() => {
  vi.stubEnv("ADMIN_SESSION_SECRET", SECRET);
  vi.stubEnv("ADMIN_SESSION_SECRET_PREVIOUS", "");
  vi.stubEnv("ADMIN_SESSION_MAX_HOURS", "12");
  vi.stubEnv("NEXT_PUBLIC_ADMIN_LOCK_MINUTES", "30");
  vi.stubEnv("NEXT_PUBLIC_ADMIN_SIGNOUT_AFTER_LOCK_MINUTES", "240");
});
afterEach(() => vi.unstubAllEnvs());

describe("session cookie", () => {
  it("round-trips through encryption and hides the tokens", () => {
    const sealed = sealSession(session());
    expect(sealed).not.toContain("refresh-token-1");
    expect(sealed).not.toContain("owner@test.local");
    expect(unsealSession(sealed)).toEqual(session());
  });

  it("uses a fresh IV every time", () => {
    expect(sealSession(session())).not.toBe(sealSession(session()));
  });

  it("rejects any change to the cookie", () => {
    const sealed = sealSession(session());
    const parts = sealed.split(".");
    const body = Buffer.from(parts[3], "base64url");
    body[0] ^= 1;
    expect(unsealSession([...parts.slice(0, 3), body.toString("base64url")].join("."))).toBeNull();
    expect(unsealSession(sealed.slice(0, -2))).toBeNull();
    expect(unsealSession("v1.garbage")).toBeNull();
    expect(unsealSession("")).toBeNull();
    expect(unsealSession(undefined)).toBeNull();
  });

  it("rejects a cookie made with another key, accepts the previous key during rotation", () => {
    const sealed = sealSession(session());
    vi.stubEnv("ADMIN_SESSION_SECRET", "b".repeat(40));
    expect(unsealSession(sealed)).toBeNull();
    vi.stubEnv("ADMIN_SESSION_SECRET_PREVIOUS", SECRET);
    expect(unsealSession(sealed)?.uid).toBe(session().uid);
  });

  it("refuses to seal without a long enough secret", () => {
    vi.stubEnv("ADMIN_SESSION_SECRET", "short");
    expect(() => sealSession(session())).toThrow(/ADMIN_SESSION_SECRET/);
  });

  it("sets HttpOnly, Secure, SameSite=Strict, Path=/ and no Domain", () => {
    const o = cookieOptions(100);
    expect(o).toMatchObject({ httpOnly: true, secure: true, sameSite: "strict", path: "/" });
    expect(o).not.toHaveProperty("domain");
  });
});

describe("session timing", () => {
  it("ends after the absolute lifetime", () => {
    expect(sessionExpired(session(), now + 11 * 3_600_000)).toBe(false);
    expect(sessionExpired(session(), now + 12 * 3_600_000)).toBe(true);
  });

  it("locks after 30 idle minutes and signs out after 4 locked hours", () => {
    expect(withIdleLock(session(), now + 29 * 60_000).lockedAt).toBeNull();
    const locked = withIdleLock(session(), now + 31 * 60_000);
    expect(locked.lockedAt).toBe(now + 30 * 60_000);
    expect(sessionExpired(locked, now + 30 * 60_000 + 239 * 60_000)).toBe(false);
    expect(sessionExpired(locked, now + 30 * 60_000 + 240 * 60_000)).toBe(true);
  });
});

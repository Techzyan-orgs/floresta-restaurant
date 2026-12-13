// No "server-only" marker: the proxy (not a React Server environment) reads the session too.
// It holds no secret itself (keys come from the server environment) and uses node:crypto, so it
// can't run in a browser anyway.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/**
 * The portal's sign-in session, kept in ONE cookie that the browser can neither read
 * nor use outside this server:
 *   - HttpOnly: no script on the page (not even an injected one) can read it;
 *   - encrypted and authenticated with AES-256-GCM: copying the value out of the
 *     browser's developer tools gives nothing usable against Supabase, and any
 *     change to it is detected;
 *   - __Host- prefix, Secure, SameSite=Strict, Path=/, no Domain: sent only to this
 *     exact host, over https, and never with a request started by another site.
 *
 * Inside: the Supabase access and refresh tokens (used only by this server), the
 * user id, the two-step state, when the session started (absolute lifetime) and the
 * idle-lock state. Keys: ADMIN_SESSION_SECRET (current) and, during a key rotation,
 * ADMIN_SESSION_SECRET_PREVIOUS (still accepted for reading).
 */
export const SESSION_COOKIE = "__Host-floresta_admin";

export interface AdminSession {
  v: 1;
  /** Supabase access token (JWT) and its expiry (unix seconds) */
  at: string;
  exp: number;
  /** Supabase refresh token */
  rt: string;
  uid: string;
  email: string;
  /** Signed in with the password but the authenticator code is still due */
  mfaPending: boolean;
  /** Verified TOTP factor to challenge while mfaPending */
  factorId: string | null;
  /** When the session started (ms): absolute lifetime */
  iat: number;
  /** Last user activity (ms): idle lock */
  seen: number;
  /** Locked (idle or by hand) since this time (ms); null = unlocked */
  lockedAt: number | null;
  /** Random id of this portal session: its lock and sign-out are also kept in the database (sessionState.ts) */
  sid?: string;
}

const AAD = Buffer.from("floresta-admin-session/v1");

function deriveKey(secret: string): Buffer {
  return Buffer.from(hkdfSync("sha256", Buffer.from(secret, "utf8"), Buffer.alloc(0), Buffer.from("floresta admin session key"), 32));
}

/** [current, previous?] keys with a short id each, so a rotated key can still be read. */
function keys(): { id: string; key: Buffer }[] {
  const out: { id: string; key: Buffer }[] = [];
  for (const name of ["ADMIN_SESSION_SECRET", "ADMIN_SESSION_SECRET_PREVIOUS"] as const) {
    const secret = process.env[name] ?? "";
    if (secret.length >= 32) {
      const key = deriveKey(secret);
      out.push({ id: key.subarray(0, 4).toString("hex"), key });
    }
  }
  return out;
}

export function sessionConfigured(): boolean {
  return keys().length > 0;
}

export function sealSession(s: AdminSession): string {
  const [current] = keys();
  if (!current) throw new Error("ADMIN_SESSION_SECRET is missing or shorter than 32 characters");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", current.key, iv);
  cipher.setAAD(AAD);
  const body = Buffer.concat([cipher.update(JSON.stringify(s), "utf8"), cipher.final(), cipher.getAuthTag()]);
  return `v1.${current.id}.${iv.toString("base64url")}.${body.toString("base64url")}`;
}

/** The session, or null for a missing, tampered, foreign or malformed cookie. */
export function unsealSession(value: string | undefined | null): AdminSession | null {
  if (!value || value.length > 6000) return null;
  const parts = value.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return null;
  const key = keys().find((k) => k.id === parts[1]);
  if (!key) return null;
  try {
    const iv = Buffer.from(parts[2], "base64url");
    const body = Buffer.from(parts[3], "base64url");
    if (iv.length !== 12 || body.length < 17) return null;
    const decipher = createDecipheriv("aes-256-gcm", key.key, iv);
    decipher.setAAD(AAD);
    decipher.setAuthTag(body.subarray(body.length - 16));
    const json = Buffer.concat([decipher.update(body.subarray(0, body.length - 16)), decipher.final()]).toString("utf8");
    const s = JSON.parse(json) as AdminSession;
    if (s?.v !== 1 || typeof s.at !== "string" || typeof s.rt !== "string" || typeof s.uid !== "string") return null;
    if (s.sid !== undefined && !(typeof s.sid === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(s.sid))) return null;
    return s;
  } catch {
    return null;
  }
}

/** Timing rules (minutes / hours from the environment, with safe defaults and bounds). */
const num = (name: string, fallback: number, min: number, max: number) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
};
export const sessionRules = () => ({
  /** Absolute lifetime: sign in again after this, whatever happens */
  maxAgeMs: num("ADMIN_SESSION_MAX_HOURS", 12, 1, 24) * 3_600_000,
  /** No user activity for this long → locked (0 = never) */
  lockAfterMs: num("NEXT_PUBLIC_ADMIN_LOCK_MINUTES", 60, 0, 24 * 60) * 60_000,
  /** Locked for this long → signed out (0 = never) */
  signOutAfterLockMs: num("NEXT_PUBLIC_ADMIN_SIGNOUT_AFTER_LOCK_MINUTES", 240, 0, 24 * 60) * 60_000,
});

export function cookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: true,
    sameSite: "strict" as const,
    path: "/",
    maxAge: Math.max(0, Math.floor(maxAgeSeconds)),
    priority: "high" as const,
  };
}

/** Seconds the cookie may live: the rest of the absolute lifetime. */
export function remainingSeconds(s: AdminSession, now = Date.now()): number {
  return (s.iat + sessionRules().maxAgeMs - now) / 1000;
}

/** Expired, or locked for longer than allowed: the session must end. */
export function sessionExpired(s: AdminSession, now = Date.now()): boolean {
  const r = sessionRules();
  if (now - s.iat >= r.maxAgeMs) return true;
  if (s.lockedAt !== null && r.signOutAfterLockMs > 0 && now - s.lockedAt >= r.signOutAfterLockMs) return true;
  return false;
}

/** Applies the idle lock: returns the session locked if it has been idle too long. */
export function withIdleLock(s: AdminSession, now = Date.now()): AdminSession {
  const r = sessionRules();
  if (s.lockedAt === null && r.lockAfterMs > 0 && now - s.seen >= r.lockAfterMs) return { ...s, lockedAt: s.seen + r.lockAfterMs };
  return s;
}

/** Reads the "exp" claim of a JWT without trusting it (expiry bookkeeping only; Supabase verifies tokens). */
export function jwtClaims(token: string): { exp?: number; aal?: string; amr?: { method?: string; timestamp?: number }[]; session_id?: string } {
  try {
    return JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
  } catch {
    return {};
  }
}

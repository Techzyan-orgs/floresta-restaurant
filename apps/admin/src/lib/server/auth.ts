import "server-only";
import { createHash } from "node:crypto";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { verifyTurnstile } from "@shared/lib/server/security";
import { cafeId, supabaseCaptcha } from "./config";
import { AdminError } from "./errors";
import { jwtClaims, type AdminSession } from "./session";
import { anonClient, userClient } from "./supabase";

/** Turnstile action every portal password form uses. */
export const LOGIN_ACTION = "login";

export const emailKey = (email: string) => createHash("sha256").update(email.trim().toLowerCase()).digest("base64url").slice(0, 24);

/**
 * Bot check before anything is sent to Supabase Auth with a password.
 * Supabase Auth CAPTCHA on (NEXT_PUBLIC_AUTH_CAPTCHA=true): the token is handed to
 * Supabase, which verifies it. Off: this server verifies it with Cloudflare itself,
 * so sign-in is never left without a bot check in production.
 * Returns the token to pass to Supabase (or undefined).
 */
export async function botCheck(token: unknown, ip: string | null): Promise<string | undefined> {
  if (supabaseCaptcha()) {
    if (typeof token !== "string" || token.length < 10 || token.length > 2048) throw new AdminError(400, "Please complete the security check.", "CAPTCHA");
    return token;
  }
  const result = await verifyTurnstile(token, ip, LOGIN_ACTION);
  if (result === "unconfigured") throw new AdminError(503, "Sign-in is paused: the security check isn't configured on the server.", "CAPTCHA_UNCONFIGURED");
  if (result === "failed") throw new AdminError(400, "Please complete the security check.", "CAPTCHA");
  return undefined;
}

/** Signs in with email + password. The caller decides whether to keep or end the session. */
export async function passwordSignIn(email: string, password: string, captchaToken: unknown, ip: string | null): Promise<{ client: SupabaseClient; session: Session }> {
  const supabaseToken = await botCheck(captchaToken, ip);
  const client = anonClient();
  const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password, options: supabaseToken ? { captchaToken: supabaseToken } : undefined });
  if (error || !data.session) {
    const msg = error?.message ?? "";
    if (/captcha/i.test(msg)) throw new AdminError(400, "Please complete the security check.", "CAPTCHA");
    if (/rate limit|too many/i.test(msg)) throw new AdminError(429, "Too many attempts. Please wait a few minutes and try again.", "RATE_LIMITED");
    if (/not confirmed/i.test(msg)) throw new AdminError(401, "This account's email address isn't confirmed yet.", "EMAIL_NOT_CONFIRMED");
    throw new AdminError(401, "Wrong email or password.", "BAD_CREDENTIALS");
  }
  return { client, session: data.session };
}

/**
 * Checks a member's password without touching their portal session: signs in on the
 * server and ends that extra session straight away. Used before sensitive changes
 * (new password, removing two-step verification, unlocking).
 */
export async function verifyPassword(email: string, password: string, captchaToken: unknown, ip: string | null): Promise<void> {
  try {
    const { client } = await passwordSignIn(email, password, captchaToken, ip);
    await client.auth.signOut({ scope: "local" }).catch(() => undefined);
  } catch (err) {
    if (err instanceof AdminError && err.code === "BAD_CREDENTIALS") throw new AdminError(401, "That password isn't right.", "BAD_PASSWORD");
    throw err;
  }
}

/** Is this user a member of THIS cafe? (Their own membership row is readable to them.) */
export async function isMember(accessToken: string, uid: string): Promise<boolean> {
  const { data, error } = await userClient(accessToken).from("cafe_members").select("role").eq("cafe_id", cafeId()).eq("user_id", uid).maybeSingle();
  return !error && !!data;
}

/** The verified authenticator factor to ask for, when this session still needs its code. */
export async function pendingFactor(client: SupabaseClient): Promise<string | null> {
  const { data: aal } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal1" || aal.nextLevel !== "aal2") return null;
  const { data: factors } = await client.auth.mfa.listFactors();
  return factors?.totp?.find((f) => f.status === "verified")?.id ?? null;
}

/** A new portal session from a Supabase session. */
export function newSession(session: Session, opts: { factorId: string | null; recoveryUntil?: number | null }, now = Date.now()): AdminSession {
  return {
    v: 1,
    at: session.access_token,
    rt: session.refresh_token,
    exp: session.expires_at ?? jwtClaims(session.access_token).exp ?? 0,
    uid: session.user.id,
    email: session.user.email ?? "",
    mfaPending: !!opts.factorId,
    factorId: opts.factorId,
    recoveryUntil: opts.recoveryUntil ?? null,
    iat: now,
    seen: now,
    lockedAt: null,
  };
}

/** The portal session with new Supabase tokens (after a two-step code or a password change). */
export function withTokens(s: AdminSession, session: Session): AdminSession {
  return { ...s, at: session.access_token, rt: session.refresh_token, exp: session.expires_at ?? jwtClaims(session.access_token).exp ?? 0 };
}

/** The access token proves a password-recovery sign-in made within the last 15 minutes. */
export function freshRecovery(accessToken: string, now = Date.now()): boolean {
  const amr = jwtClaims(accessToken).amr ?? [];
  return amr.some((a) => a?.method === "recovery" && typeof a.timestamp === "number" && now / 1000 - a.timestamp < 15 * 60);
}

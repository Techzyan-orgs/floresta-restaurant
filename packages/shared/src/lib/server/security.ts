import "server-only";
import { isIP } from "node:net";

/**
 * Request-level guards shared by the public API routes.
 */

/**
 * Client IP for rate limiting, or null when it can't be trusted/determined.
 *
 * Request headers are client-controlled unless the hosting edge overwrites
 * them, so the source is chosen explicitly:
 *   TRUSTED_IP_HEADER set  → that header only (e.g. "cf-connecting-ip" behind
 *                            Cloudflare, "x-real-ip" behind an nginx that sets it).
 *                            For "x-forwarded-for" the LAST entry is used: it is
 *                            the one your own proxy appended.
 *   on Vercel (VERCEL=1)   → x-real-ip, which Vercel's edge always overwrites.
 *   otherwise              → the last x-forwarded-for entry (added by the nearest
 *                            proxy), then x-real-ip.
 */
export function clientIp(req: Request): string | null {
  const pick = (header: string, last: boolean) => {
    const raw = req.headers.get(header);
    if (!raw) return null;
    const parts = raw.split(",").map((s) => s.trim()).filter(Boolean);
    const ip = (last ? parts.at(-1) : parts[0])?.replace(/^\[|\]$/g, "") ?? "";
    return isIP(ip) ? ip : null;
  };
  const configured = process.env.TRUSTED_IP_HEADER?.trim().toLowerCase();
  if (configured) return pick(configured, configured === "x-forwarded-for");
  if (process.env.VERCEL) return pick("x-real-ip", false) ?? pick("x-forwarded-for", false);
  return pick("x-forwarded-for", true) ?? pick("x-real-ip", false);
}

/**
 * CSRF defence: browsers always send Origin on cross-site POSTs. Reject any
 * state-changing request whose Origin isn't this site (or ALLOWED_ORIGINS).
 */
export function isCrossSite(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return true;
  }
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const allowed = (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      try {
        return new URL(s).host;
      } catch {
        return s;
      }
    });
  return originHost !== host && !allowed.includes(originHost);
}

export type TurnstileResult = "ok" | "failed" | "unconfigured";

/** Bot check is switched off on purpose (local development, or an emergency in production). */
function turnstileDisabled(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.TURNSTILE_DISABLED === "true";
}

/**
 * Cloudflare Turnstile bot check.
 *   - Keys set: the token must verify, for this action.
 *   - No secret in production: "unconfigured" (fails closed; the routes answer
 *     503 so the site falls back to WhatsApp instead of taking unprotected orders).
 *   - Development, or TURNSTILE_DISABLED=true: every request passes.
 */
export async function verifyTurnstile(token: unknown, ip: string | null, action: string): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (turnstileDisabled()) return "ok";
    console.error("[security] TURNSTILE_SECRET_KEY is not set in production: public forms are refusing requests.");
    return "unconfigured";
  }
  if (typeof token !== "string" || token.length < 10 || token.length > 2048) return "failed";
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set("remoteip", ip);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(5000),
    });
    const data = (await res.json()) as { success?: boolean; action?: string };
    // A token solved for another form (e.g. the opt-in card) can't be replayed at checkout
    return data.success === true && (!data.action || data.action === action) ? "ok" : "failed";
  } catch (err) {
    console.error("[security] Turnstile verification failed:", err instanceof Error ? err.message : err);
    return "failed";
  }
}

export type JsonBody = Record<string, unknown>;

/**
 * Reads a JSON object body without buffering more than `maxBytes`.
 * Returns the object, or an HTTP status + message for the caller to send.
 */
export async function readJsonObject(req: Request, maxBytes: number): Promise<{ body: JsonBody } | { status: number; error: string }> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return { status: 413, error: "Request too large." };
  if (!req.body) return { status: 400, error: "Invalid request." };

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return { status: 413, error: "Request too large." };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return { status: 400, error: "Invalid request." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { status: 400, error: "Invalid request." };
  return { body: parsed as JsonBody };
}

export { indianMobile } from "@shared/lib/phone";

/** A string field trimmed and cut to `max` characters, or null. */
export function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t ? t.slice(0, max) : null;
}

import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { CACHE_TAGS, type CacheTag } from "@shared/lib/cacheTags";

/**
 * Server-to-server cache refresh: the admin portal (apps/admin) asks the public site
 * (apps/web) to refresh cached menu / storefront / offers data after an edit.
 *
 * The request is signed with REVALIDATE_SECRET (a random value at least 32 characters
 * long, set on both deployments and nowhere else): HMAC-SHA256 over
 * "<unix seconds>.<comma-separated tags>". The public site accepts it only if the
 * signature matches, the timestamp is within 5 minutes and every tag is known.
 * A leaked secret could at most make the public site refresh its cache more often.
 */
export const REVALIDATE_HEADER = "x-floresta-signature";
const MAX_SKEW_S = 300;

function secret(): string | null {
  const s = process.env.REVALIDATE_SECRET ?? "";
  return s.length >= 32 ? s : null;
}

const mac = (key: string, payload: string) => createHmac("sha256", key).update(payload).digest("hex");

/** Header value for a refresh request, or null when REVALIDATE_SECRET isn't configured. */
export function signRevalidation(tags: readonly CacheTag[], now = Date.now()): { header: string; body: string } | null {
  const key = secret();
  if (!key) return null;
  const ts = Math.floor(now / 1000);
  const list = [...new Set(tags)].sort().join(",");
  return { header: `t=${ts},v1=${mac(key, `${ts}.${list}`)}`, body: JSON.stringify({ tags: list ? list.split(",") : [] }) };
}

/** The verified tags, or null when the request isn't genuine. */
export function verifyRevalidation(header: string | null, tags: unknown, now = Date.now()): CacheTag[] | null {
  const key = secret();
  if (!key || !header || !Array.isArray(tags) || tags.length === 0 || tags.length > CACHE_TAGS.length) return null;
  if (!tags.every((t): t is CacheTag => typeof t === "string" && (CACHE_TAGS as readonly string[]).includes(t))) return null;
  const m = /^t=(\d{9,11}),v1=([0-9a-f]{64})$/.exec(header);
  if (!m) return null;
  const ts = Number(m[1]);
  if (Math.abs(now / 1000 - ts) > MAX_SKEW_S) return null;
  const list = [...new Set(tags)].sort().join(",");
  const expected = Buffer.from(mac(key, `${ts}.${list}`), "hex");
  const given = Buffer.from(m[2], "hex");
  return expected.length === given.length && timingSafeEqual(expected, given) ? [...new Set(tags)] : null;
}

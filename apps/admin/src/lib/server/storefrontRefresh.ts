import "server-only";
import { site } from "@shared/config/site";
import type { CacheTag } from "@shared/lib/cacheTags";
import { REVALIDATE_HEADER, signRevalidation } from "@shared/lib/server/revalidateSignature";

/**
 * Asks the public site to refresh its cached data after an edit (signed request,
 * see @shared/lib/server/revalidateSignature.ts). STOREFRONT_URL overrides the
 * public site's address for local development (e.g. http://localhost:3000).
 * Returns false when the refresh didn't go through; the public site then shows
 * the change within a few minutes on its own.
 */
export async function refreshStorefront(tags: readonly CacheTag[]): Promise<boolean> {
  if (tags.length === 0) return true;
  const signed = signRevalidation(tags);
  if (!signed) {
    console.error("[storefront] REVALIDATE_SECRET is missing or shorter than 32 characters; the public site can't be refreshed");
    return false;
  }
  const base = (process.env.STOREFRONT_URL || site.url).replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/api/revalidate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", [REVALIDATE_HEADER]: signed.header },
      body: signed.body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5_000),
    });
    return res.ok;
  } catch (err) {
    console.error("[storefront] refresh failed:", err instanceof Error ? err.message : err);
    return false;
  }
}

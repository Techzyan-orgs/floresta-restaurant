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
  // Two tries: a website that has just started (or, in development, is compiling the
  // refresh route on its first call) can take several seconds to answer the first time.
  for (let attempt = 1; attempt <= 2; attempt++) {
    // A fresh signature each try (it carries a timestamp)
    const req = attempt === 1 ? signed : signRevalidation(tags);
    if (!req) return false;
    try {
      const res = await fetch(`${base}/api/revalidate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", [REVALIDATE_HEADER]: req.header },
        body: req.body,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(attempt === 1 ? 12_000 : 8_000),
      });
      if (res.ok) return true;
      // 404 = the website refused the signature: REVALIDATE_SECRET differs between the two apps
      console.error(
        `[storefront] refresh refused by ${base} (HTTP ${res.status})${res.status === 404 ? ": check that REVALIDATE_SECRET is the same on the website and the portal" : ""}`
      );
      if (res.status < 500) return false;
    } catch (err) {
      console.error(`[storefront] refresh attempt ${attempt} to ${base} failed:`, err instanceof Error ? err.message : err);
    }
  }
  return false;
}

"use client";

import type { CacheTag } from "@shared/lib/cacheTags";
import { apiPost } from "@/lib/api";

/**
 * Asks the public site to show an edit right away (the portal's server sends it a
 * signed request). Returns false when the refresh didn't go through: the public
 * site then shows the change within a few minutes on its own.
 */
export async function revalidateStorefront(tags: CacheTag[]): Promise<boolean> {
  try {
    return (await apiPost<{ refreshed: boolean }>("storefront/refresh", { tags })).refreshed;
  } catch {
    return false;
  }
}

/** Message shown when revalidateStorefront() returns false. */
export const REFRESH_FAILED = "Saved, but the website couldn't be refreshed right now. It will show the change within a few minutes.";

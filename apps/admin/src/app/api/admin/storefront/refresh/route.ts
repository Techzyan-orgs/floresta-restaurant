import { z } from "zod";
import { CACHE_TAGS } from "@shared/lib/cacheTags";
import { adminPost } from "@/lib/server/adminRoute";
import { refreshStorefront } from "@/lib/server/storefrontRefresh";

const Input = z.strictObject({ tags: z.array(z.enum(CACHE_TAGS)).min(1).max(CACHE_TAGS.length) });

/**
 * After an edit (menu, timings, offers), asks the public site to show it right away
 * (signed server-to-server request). At most 30 a minute per person.
 */
export const POST = adminPost({ input: Input, limit: { windowS: 60, max: 30 } }, async ({ input }) => {
  const refreshed = await refreshStorefront([...new Set(input.tags)]);
  return { refreshed };
});

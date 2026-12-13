import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fromDbError } from "./errors";

/**
 * Calls an api.* function that newer databases have, and says when the caller should
 * use its older way instead:
 *   - the function doesn't exist yet (database older than the portal): remembered for
 *     5 minutes so each request doesn't ask again;
 *   - the database cancelled it for taking too long (very large ranges): the older way
 *     reads in small pages, each well within the limit.
 * Any other error (permission, a message for staff) is raised as usual.
 */
const missingSince = new Map<string, number>();

export function isMissingFunction(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code;
  return code === "PGRST202" || code === "42883";
}

export async function tryRpc<T>(db: SupabaseClient, name: string, args: Record<string, unknown>): Promise<{ ok: true; data: T } | { ok: false }> {
  const since = missingSince.get(name);
  if (since && Date.now() - since < 5 * 60_000) return { ok: false };
  const { data, error } = await db.schema("api").rpc(name, args);
  if (error) {
    if (isMissingFunction(error)) {
      missingSince.set(name, Date.now());
      return { ok: false };
    }
    if ((error as { code?: unknown }).code === "57014") return { ok: false }; // statement timeout
    throw fromDbError(error, name);
  }
  missingSince.delete(name);
  return { ok: true, data: data as T };
}

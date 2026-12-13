import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AdminError, must } from "./errors";

/**
 * A change that touched no row isn't a success: the row was deleted meanwhile (404) or
 * the database didn't allow the change (403). Before, both looked like "saved".
 */
export async function noRowChanged(db: SupabaseClient, table: string, cafeId: string, id: string, what: string, deleting = false): Promise<void> {
  const still = must(await db.from(table).select("id").eq("cafe_id", cafeId).eq("id", id).maybeSingle(), `${what} check`);
  if (!still) {
    if (deleting) return; // already gone: that's what was asked
    throw new AdminError(404, `This ${what} no longer exists. Refresh the page.`, "NOT_FOUND");
  }
  throw new AdminError(403, "You don't have permission to do that.", "FORBIDDEN");
}

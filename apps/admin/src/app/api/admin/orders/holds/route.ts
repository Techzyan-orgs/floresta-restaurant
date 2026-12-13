import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";

export interface OrderHold {
  order_id: string;
  held_by: string;
  held_by_name: string | null;
  purpose: "payment" | "bill" | "credit_note" | "status";
  expires_at: string;
  /** When the hold was taken (database 1.23.0) */
  held_since?: string;
}

/** A hold stops blocking others 15 minutes after it was taken (database 1.23.0, private.hold_blocks). */
const MAX_HOLD_MS = 15 * 60_000;

/** Orders someone is working on right now (holds that haven't expired and are under 15 minutes old). */
export const GET = adminGet({}, async ({ db, session }) => {
  const rows = must(
    await db
      .from("order_holds")
      .select("*") // held_since only exists from database 1.23.0
      .eq("cafe_id", cafeId())
      .gt("expires_at", new Date().toISOString()),
    "holds"
  );
  const me = session?.uid;
  const now = Date.now();
  const holds = ((rows ?? []) as (OrderHold & { cafe_id?: string })[])
    .filter((h) => h.held_by !== me && !(h.held_since && now - Date.parse(h.held_since) >= MAX_HOLD_MS))
    .map(({ order_id, held_by, held_by_name, purpose, expires_at }) => ({ order_id, held_by, held_by_name, purpose, expires_at }));
  return { holds };
});

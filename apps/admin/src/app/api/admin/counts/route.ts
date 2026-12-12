import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { eventTopic } from "@/lib/server/events";

/**
 * Badge numbers (orders waiting, booking requests waiting) and the current alert
 * channel. Polled in the background; reachable while locked so the lock screen and
 * the chime keep working. Counts only: no customer details.
 */
export const GET = adminGet({ allowLocked: true, limit: { windowS: 60, max: 120 } }, async ({ db, branch }) => {
  const b = await branch();
  const [orders, bookings, events] = await Promise.all([
    db.from("orders").select("id", { count: "exact", head: true }).eq("cafe_id", cafeId()).eq("branch_id", b.id).eq("status", "pending"),
    db.from("reservations").select("id", { count: "exact", head: true }).eq("cafe_id", cafeId()).eq("branch_id", b.id).eq("status", "requested"),
    eventTopic(db),
  ]);
  return {
    pendingOrders: orders.error ? 0 : (orders.count ?? 0),
    // Bookings (migration 0010); an error (table not there yet) just shows no badge
    pendingBookings: bookings.error ? 0 : (bookings.count ?? 0),
    events,
  };
});

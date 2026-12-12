import { istDateKey, istDayStart } from "@/lib/admin/types";
import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { AdminError, fromDbError } from "@/lib/server/errors";
import { fetchAll } from "@/lib/server/fetchAll";

const BOOKING_COLUMNS = "id, booking_ref, name, phone, guests, booking_date, booking_time, occasion, notes, status, staff_note, source, created_at";

/** Bookings page: every booking at this outlet from two months back onwards, in date order. */
export const GET = adminGet({}, async ({ db, branch }) => {
  const b = await branch();
  const from = istDateKey(istDayStart(60));
  try {
    const { rows } = await fetchAll<Record<string, unknown>>(
      (start, end) =>
        db
          .from("reservations")
          .select(BOOKING_COLUMNS)
          .eq("cafe_id", cafeId())
          .eq("branch_id", b.id)
          .gte("booking_date", from)
          .order("booking_date")
          .order("booking_time")
          .order("id")
          .range(start, end),
      20_000,
      "bookings"
    );
    return { bookings: rows };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/reservations|does not exist|schema cache/i.test(msg)) {
      throw new AdminError(409, "Bookings aren't set up in the database yet. Run migration 20261203000010_reservations.sql in Supabase.", "MIGRATION_NEEDED");
    }
    throw err instanceof AdminError ? err : fromDbError(err, "bookings");
  }
});

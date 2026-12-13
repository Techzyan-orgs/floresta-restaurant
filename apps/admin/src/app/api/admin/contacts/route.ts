import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { fetchAll } from "@/lib/server/fetchAll";
import { tryRpc } from "@/lib/server/rpc";

/**
 * Contacts page (managers and owners; the database also limits these tables to them):
 * the customer book, WhatsApp opt-ins and booking contacts. The opt-in and booking
 * tables come from later migrations; without them the list still works. One call to the
 * database (api.contacts_v1); with an older database, read page by page as before.
 */
export const GET = adminGet({ role: "manager", limit: { windowS: 60, max: 30 } }, async ({ db }) => {
  const id = cafeId();
  const one = await tryRpc<{ customers: unknown[] | null; optins: unknown[] | null; bookings: unknown[] | null }>(db, "contacts_v1", { p_cafe_id: id });
  if (one.ok) return { customers: one.data.customers ?? [], optins: one.data.optins ?? [], bookings: one.data.bookings ?? [] };
  const customers = await fetchAll(
    (from, to) => db.from("cafe_customers").select("phone, name, order_count, first_seen_at, last_order_at").eq("cafe_id", id).order("first_seen_at").order("phone").range(from, to),
    50_000,
    "customers"
  );
  const [optins, bookings] = await Promise.all([
    fetchAll(
      (from, to) => db.from("whatsapp_optins").select("id, phone, name, status, source, consent_text, opted_in_at, opted_out_at").eq("cafe_id", id).order("opted_in_at").order("id").range(from, to),
      50_000,
      "opt-ins"
    ).catch(() => null),
    fetchAll((from, to) => db.from("reservations").select("phone, name, booking_date, created_at").eq("cafe_id", id).order("created_at").order("id").range(from, to), 50_000, "booking contacts").catch(
      () => null
    ),
  ]);
  return { customers: customers.rows, optins: optins?.rows ?? null, bookings: bookings?.rows ?? null };
});

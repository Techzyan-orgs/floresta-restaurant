import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";

/** Special Offers page: the latest 100 offers, newest end date first. */
export const GET = adminGet({}, async ({ db }) => {
  const offers = must(await db.from("special_offers").select("*").eq("cafe_id", cafeId()).order("ends_at", { ascending: false }).limit(100), "offers");
  return { offers: offers ?? [] };
});

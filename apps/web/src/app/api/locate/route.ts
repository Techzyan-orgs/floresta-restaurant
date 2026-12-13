import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@shared/lib/server/db";
import { clientIp, isCrossSite, readJsonObject } from "@shared/lib/server/security";

const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: NO_STORE });

// OpenStreetMap's Nominatim allows at most one request a second per application
let lastCall = 0;

type Addr = Partial<Record<
  "house_number" | "house_name" | "building" | "road" | "neighbourhood" | "suburb" | "quarter" | "city_district" | "city" | "town" | "village" | "state_district" | "postcode",
  string
>>;

/**
 * PUBLIC: turns the customer's current position (from their browser, with their
 * permission) into a street address for the delivery form. Asked of OpenStreetMap
 * (Nominatim) from the server; only the coordinates are sent, nothing about the
 * customer. Nothing is stored. Body: { lat, lng }.
 */
export async function POST(req: NextRequest) {
  if (isCrossSite(req)) return fail("Cross-site request blocked.", 403);
  const read = await readJsonObject(req, 500);
  if ("status" in read) return fail(read.error, read.status);
  const lat = Number(read.body.lat);
  const lng = Number(read.body.lng);
  // India only (the restaurant delivers locally)
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 6 || lat > 38 || lng < 68 || lng > 98) {
    return fail("That location is outside India. Please type your address.", 400);
  }

  const sql = getDb();
  const ip = clientIp(req);
  if (sql && ip) {
    try {
      const [{ ok }] = await sql<{ ok: boolean }[]>`select api.rate_limit_hit(${`locate:ip:${ip}`}, 3600, 15) as ok`;
      if (!ok) return fail("Too many tries. Please type your address.", 429);
    } catch {
      /* the limit is a courtesy; carry on */
    }
  }
  const now = Date.now();
  if (now - lastCall < 1100) return fail("Busy right now. Please try again in a moment.", 429);
  lastCall = now;

  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.search = new URLSearchParams({ format: "jsonv2", lat: lat.toFixed(6), lon: lng.toFixed(6), zoom: "18", addressdetails: "1", "accept-language": "en" }).toString();
  let a: Addr;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "FlorestaRestaurantWebsite/1.0 (delivery address lookup)", Accept: "application/json" },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(String(res.status));
    a = ((await res.json()) as { address?: Addr }).address ?? {};
  } catch {
    return fail("Couldn't look up your address. Please type it.", 502);
  }

  const street = [[a.house_number, a.house_name ?? a.building].filter(Boolean).join(" "), a.road].filter(Boolean).join(", ");
  const area = a.neighbourhood ?? a.quarter ?? a.suburb ?? a.city_district;
  const city = a.city ?? a.town ?? a.village ?? a.state_district;
  const parts = [street, area, city].filter((p, i, all) => p && all.indexOf(p) === i);
  if (!parts.length) return fail("Couldn't find an address here. Please type it.", 404);
  const pincode = /^\d{6}$/.test((a.postcode ?? "").replace(/\s/g, "")) ? a.postcode!.replace(/\s/g, "") : "";
  return NextResponse.json({ address: parts.join(", "), pincode }, { headers: NO_STORE });
}

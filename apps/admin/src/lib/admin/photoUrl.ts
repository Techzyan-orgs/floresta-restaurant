import { site } from "@shared/config/site";

/** Supabase Storage bucket for dish and category photos (migration 0004). Path: <cafe_id>/<file>. */
export const PHOTO_BUCKET = "menu-images";

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const OWN_HOST = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").host;
  } catch {
    return "";
  }
})();

/**
 * Site paths (/images/...) or photos uploaded to THIS project's bucket. Only the
 * project's own host: it is the only one the public site's image optimiser loads.
 * Checked in the browser (friendly message) and again on the server.
 */
export const PHOTO_URL = new RegExp(
  `^(/images/[\\w/.-]+${OWN_HOST ? `|https://${escapeRe(OWN_HOST)}/storage/v1/object/public/menu-images/[\\w/.-]+` : ""})$`
);

/**
 * Where the portal loads a photo from. Site paths (/images/...) belong to the public
 * site, which is a separate app on its own host, so they get its address in front.
 */
export function photoSrc(url: string): string {
  return url.startsWith("/") ? `${site.url}${url}` : url;
}

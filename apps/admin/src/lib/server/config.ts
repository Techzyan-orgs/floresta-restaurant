import "server-only";

/**
 * Server-side settings of the admin portal. The Supabase URL and the publishable
 * (anon) key are not secrets: the browser also uses them for live alerts. What makes
 * the portal safe is that no SIGN-IN token ever reaches the browser.
 */
export const supabaseUrl = () => process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const cafeId = () => process.env.NEXT_PUBLIC_CAFE_ID ?? "";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Everything the portal needs to talk to Supabase for this cafe. */
export function portalConfigured(): boolean {
  return /^https:\/\/[^/]+$/.test(supabaseUrl().replace(/\/+$/, "")) && supabaseAnonKey().length > 20 && UUID.test(cafeId());
}

/** Turnstile on sign-in forms: Supabase checks the token itself when its Auth CAPTCHA is on (NEXT_PUBLIC_AUTH_CAPTCHA=true). */
export const supabaseCaptcha = () => process.env.NEXT_PUBLIC_AUTH_CAPTCHA === "true";

/**
 * Start-up configuration check (run from src/instrumentation.ts). Problems are
 * logged loudly once when the server starts, so a half-configured deployment
 * is noticed before customers notice it.
 *   error   → a feature is broken or unsafe in production
 *   warning → a placeholder or an optional safety net is missing
 */
export interface EnvProblem {
  level: "error" | "warning";
  message: string;
}

export function checkEnvironment(env: NodeJS.ProcessEnv = process.env): EnvProblem[] {
  const problems: EnvProblem[] = [];
  const prod = env.NODE_ENV === "production";
  const error = (message: string) => problems.push({ level: prod ? "error" : "warning", message });
  const warn = (message: string) => problems.push({ level: "warning", message });

  if (!env.TENANT_DATABASE_URL) error("TENANT_DATABASE_URL is not set: the live menu, online ordering and bookings are off (WhatsApp fallback).");
  else if (!/^postgres(ql)?:\/\/t_[a-z0-9_]+\./.test(env.TENANT_DATABASE_URL)) error("TENANT_DATABASE_URL must log in as the tenant role (t_<cafe>.<project-ref>), never as postgres.");

  if (!env.NEXT_PUBLIC_SUPABASE_URL) warn("NEXT_PUBLIC_SUPABASE_URL is not set: dish photos uploaded in the admin portal can't be shown.");
  // The public site never needs a Supabase key; a service-role key here would be a disaster
  if (env.NEXT_PUBLIC_SUPABASE_ANON_KEY && /service_role/.test(atobSafe(env.NEXT_PUBLIC_SUPABASE_ANON_KEY.split(".")[1] ?? ""))) {
    problems.push({ level: "error", message: "NEXT_PUBLIC_SUPABASE_ANON_KEY is a service_role key. Remove it from the public site NOW (it doesn't need any Supabase key) and rotate the service key." });
  }
  if ((env.REVALIDATE_SECRET ?? "").length < 32) warn("REVALIDATE_SECRET is missing or shorter than 32 characters: edits in the admin portal reach the website only after a few minutes. Use the same value as the portal.");
  if (!env.NEXT_PUBLIC_ADMIN_URL) warn("NEXT_PUBLIC_ADMIN_URL is not set: old /admin links on this site show 'Not found' instead of going to the admin portal.");

  const site = env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const secret = env.TURNSTILE_SECRET_KEY;
  if (!!site !== !!secret) error("Set BOTH NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY (or neither): with only one, forms either aren't protected or always fail.");
  if (prod && !secret && env.TURNSTILE_DISABLED !== "true") {
    error("Turnstile keys are missing: in production the order, booking and opt-in forms refuse requests (the site falls back to WhatsApp) until they are set.");
  }
  if (prod && env.TURNSTILE_DISABLED === "true") warn("TURNSTILE_DISABLED=true: public forms have no bot protection.");

  const whatsapp = !!(env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID && env.CAFE_ALERT_WHATSAPP);
  const telegram = !!(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID);
  if (!whatsapp && !telegram) error("No new-order alert channel (WhatsApp Cloud API or Telegram): orders are only seen if the admin portal is open.");
  if (whatsapp && !env.WHATSAPP_ORDER_TEMPLATE) warn("WHATSAPP_ORDER_TEMPLATE is not set: plain-text alerts are only delivered inside WhatsApp's 24-hour window.");
  if (!env.ALERT_WEBHOOK_URL) warn("ALERT_WEBHOOK_URL is not set: operational alerts (failed orders, database outages, crashes) only go to the server log.");

  if (!env.NEXT_PUBLIC_SITE_URL || /example\.com/.test(env.NEXT_PUBLIC_SITE_URL)) {
    error("NEXT_PUBLIC_SITE_URL is not set to the real domain: canonical URLs, the sitemap and link previews point to a placeholder.");
  }
  if (prod && !env.VERCEL && !env.TRUSTED_IP_HEADER) {
    warn("Not on Vercel and TRUSTED_IP_HEADER is not set: per-IP rate limits use the last X-Forwarded-For entry. Set the header your proxy writes.");
  }
  return problems;
}

function atobSafe(s: string): string {
  try {
    return Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
  } catch {
    return "";
  }
}

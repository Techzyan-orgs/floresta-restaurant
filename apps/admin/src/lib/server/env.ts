/**
 * Admin portal start-up configuration check (run from src/instrumentation.ts).
 *   error   → the portal is broken or unsafe in production
 *   warning → something optional or a placeholder is missing
 */
export interface EnvProblem {
  level: "error" | "warning";
  message: string;
}

function jwtRole(token: string): string {
  try {
    return String(JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")).role ?? "");
  } catch {
    return "";
  }
}

export function checkEnvironment(env: NodeJS.ProcessEnv = process.env): EnvProblem[] {
  const problems: EnvProblem[] = [];
  const prod = env.NODE_ENV === "production";
  const error = (message: string) => problems.push({ level: prod ? "error" : "warning", message });
  const warn = (message: string) => problems.push({ level: "warning", message });

  for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_CAFE_ID"] as const) {
    if (!env[key]) error(`${key} is not set: nobody can sign in to the portal.`);
  }
  const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  if (anon && (jwtRole(anon) === "service_role" || /^sb_secret_/.test(anon))) {
    problems.push({ level: "error", message: "NEXT_PUBLIC_SUPABASE_ANON_KEY is a service-role / secret key. Replace it with the anon (publishable) key NOW and rotate the secret key." });
  }
  if (env.SUPABASE_SERVICE_ROLE_KEY) {
    problems.push({ level: "error", message: "SUPABASE_SERVICE_ROLE_KEY is set on the portal. It must never be: remove it (the portal works with each member's own token)." });
  }
  if ((env.ADMIN_SESSION_SECRET ?? "").length < 32) {
    problems.push({ level: "error", message: "ADMIN_SESSION_SECRET is missing or shorter than 32 characters: sessions can't be encrypted, so nobody can sign in." });
  }
  if (!env.TENANT_DATABASE_URL) error("TENANT_DATABASE_URL is not set: the subscription check and rate limits (sign-in attempts) are off.");
  else if (!/^postgres(ql)?:\/\/t_[a-z0-9_]+\./.test(env.TENANT_DATABASE_URL)) error("TENANT_DATABASE_URL must log in as the cafe's tenant role (t_<…>.<project-ref>), never as postgres.");
  if ((env.REVALIDATE_SECRET ?? "").length < 32) error("REVALIDATE_SECRET is missing or shorter than 32 characters: edits reach the public website only after a few minutes.");
  if (!env.NEXT_PUBLIC_SITE_URL || /example\.com/.test(env.NEXT_PUBLIC_SITE_URL)) error("NEXT_PUBLIC_SITE_URL is not set to the public site's real address: refreshing it after edits and its photos won't work.");

  const site = env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const secret = env.TURNSTILE_SECRET_KEY;
  if (!!site !== !!secret) error("Set BOTH NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY: sign-in needs both.");
  if (prod && !secret && env.NEXT_PUBLIC_AUTH_CAPTCHA !== "true" && env.TURNSTILE_DISABLED !== "true") {
    error("Turnstile keys are missing: in production sign-in, unlock and password changes are refused until they are set.");
  }
  if (!env.ALERT_WEBHOOK_URL) warn("ALERT_WEBHOOK_URL is not set: portal errors only go to the server log.");
  return problems;
}

import "server-only";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseAnonKey, supabaseUrl } from "./config";

/**
 * Supabase clients used ONLY on this server. There is no service-role key anywhere in
 * the portal: every database call runs with the signed-in member's own token, so the
 * database's row-level security and api.* permission checks apply on top of the
 * portal's own checks.
 */
const baseOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: { fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, { ...init, cache: "no-store" }) },
} as const;

/** Signed out: sign-in, password reset email, token refresh. */
export function anonClient(): SupabaseClient {
  return createClient(supabaseUrl(), supabaseAnonKey(), baseOptions);
}

/** Database queries and api.* calls as the member (their access token in every request). */
export function userClient(accessToken: string): SupabaseClient {
  return createClient(supabaseUrl(), supabaseAnonKey(), {
    ...baseOptions,
    global: { ...baseOptions.global, headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

/**
 * Supabase Auth calls that need the member's session object (two-step enrolment,
 * password change, sign-out). The session lives in memory for this one request only.
 */
export async function sessionClient(accessToken: string, refreshToken: string): Promise<{ client: SupabaseClient; session: Session | null; error: string | null }> {
  const store = new Map<string, string>();
  const client = createClient(supabaseUrl(), supabaseAnonKey(), {
    auth: {
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    },
    global: baseOptions.global,
  });
  const { data, error } = await client.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
  return { client, session: data.session, error: error ? error.message : null };
}

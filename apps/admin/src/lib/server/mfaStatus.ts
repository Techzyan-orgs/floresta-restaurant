import "server-only";
import type { AdminSession } from "./session";
import { sessionClient } from "./supabase";

/**
 * Whether the member has a verified authenticator app, for the portal's "turn on
 * two-step" reminder only (sign-in itself asks Supabase every time). Remembered for 5
 * minutes per person instead of asking Supabase on every page load; adding or removing
 * an authenticator here forgets it at once.
 */
const cache = new Map<string, { on: boolean; at: number }>();
const TTL = 5 * 60_000;

export async function mfaEnabled(s: AdminSession): Promise<boolean> {
  const hit = cache.get(s.uid);
  if (hit && Date.now() - hit.at < TTL) return hit.on;
  const { client, error } = await sessionClient(s.at, s.rt);
  if (error) return false;
  const res = await client.auth.mfa.listFactors();
  if (res.error) return false; // not remembered: asked again next time
  const on = !!res.data?.totp?.some((f) => f.status === "verified");
  if (cache.size > 1000) cache.clear();
  cache.set(s.uid, { on, at: Date.now() });
  return on;
}

export function forgetMfa(uid: string): void {
  cache.delete(uid);
}

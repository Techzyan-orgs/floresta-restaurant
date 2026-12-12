import "server-only";
import { getDb } from "@shared/lib/server/db";

/**
 * Fixed-window limits through the database's api.rate_limit_hit (keys are namespaced
 * per cafe in the database, so cafes can't affect each other). Returns true when the
 * request may go ahead.
 *
 * If the limiter itself can't be reached the request is allowed and the problem is
 * logged: sign-in still goes through Turnstile and Supabase's own limits, and every
 * other portal request needs a valid session anyway.
 */
export async function allow(key: string, windowSeconds: number, max: number): Promise<boolean> {
  const sql = getDb();
  if (!sql) return true;
  try {
    const [{ ok }] = await sql<{ ok: boolean }[]>`select api.rate_limit_hit(${`admin:${key}`.slice(0, 180)}, ${windowSeconds}, ${max}) as ok`;
    return ok;
  } catch (err) {
    console.error("[admin] rate limiter unavailable:", err instanceof Error ? err.message : err);
    return true;
  }
}

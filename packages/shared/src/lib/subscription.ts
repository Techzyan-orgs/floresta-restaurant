import postgres, { type Sql } from "postgres";
import { databaseSsl } from "@shared/lib/dbTls";

/**
 * Subscription check for the proxy (migration 0009).
 *
 * The switch is private.cafe_subscriptions.is_active in the shared database,
 * which only the platform (us) can change; the cafe cannot. The website asks
 * api.subscription_status_v1() as its own tenant role and serves only while the
 * answer is exactly `true`. The answer is reused for a minute per server
 * instance, so requests almost never wait on the database.
 *
 * If the database can't be reached the request is let through: the database
 * enforces the same switch on every order and data read anyway, and a network
 * blip shouldn't show visitors a false "no subscription" notice.
 *
 * Its own small client: the proxy isn't a React Server environment, so it
 * can't import lib/server/db (guarded by "server-only"). Nothing here is
 * NEXT_PUBLIC_, so the credentials can't reach a browser bundle.
 */

const TTL_MS = 60_000;

let client: Sql | null | undefined;
let memo: { active: boolean; at: number } | null = null;
let inflight: Promise<boolean | null> | null = null;

function db(): Sql | null {
  if (client !== undefined) return client;
  const url = process.env.TENANT_DATABASE_URL;
  client = url ? postgres(url, { prepare: false, max: 1, idle_timeout: 20, connect_timeout: 5, ssl: databaseSsl() }) : null;
  return client;
}

async function ask(sql: Sql): Promise<boolean | null> {
  try {
    const [row] = await sql<{ status: { active?: unknown } }[]>`select api.subscription_status_v1() as status`;
    return row?.status?.active === true;
  } catch (err) {
    console.error("[subscription] check failed; letting the request through:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** false = no subscription (block). true = active, or the check couldn't run (database enforces anyway). */
export async function subscriptionActive(): Promise<boolean> {
  const sql = db();
  if (!sql) return true; // no database configured (local design work)
  if (memo && Date.now() - memo.at < TTL_MS) return memo.active;
  inflight ??= ask(sql).finally(() => {
    inflight = null;
  });
  const answer = await inflight;
  // A failed check is remembered for the same minute, so a database outage
  // (or a database without migration 0009 yet) isn't retried on every request
  const active = answer ?? true;
  memo = { active, at: Date.now() };
  return active;
}

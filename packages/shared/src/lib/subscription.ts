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
 * If the database can't be reached, the last answer it gave is used (so a lapsed
 * subscription stays blocked through an outage). Only an instance that has never had
 * an answer lets the request through: the database enforces the same switch on every
 * order and data read anyway, and a network blip shouldn't show visitors a false "no
 * subscription" notice. A failed check is retried after 10 seconds.
 *
 * Its own small client: the proxy isn't a React Server environment, so it
 * can't import lib/server/db (guarded by "server-only"). Nothing here is
 * NEXT_PUBLIC_, so the credentials can't reach a browser bundle.
 */

const TTL_MS = 60_000;
const RETRY_MS = 10_000;
/** The last answer the database gave, used while it can't be reached (for up to a day) */
const KEEP_MS = 24 * 3_600_000;

let client: Sql | null | undefined;
let memo: { active: boolean; at: number; ttl: number } | null = null;
let lastKnown: { active: boolean; at: number } | null = null;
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

/** false = no subscription (block). true = active, or the check couldn't run and there is no earlier answer (database enforces anyway). */
export async function subscriptionActive(): Promise<boolean> {
  const sql = db();
  if (!sql) return true; // no database configured (local design work)
  if (memo && Date.now() - memo.at < memo.ttl) return memo.active;
  inflight ??= ask(sql).finally(() => {
    inflight = null;
  });
  const answer = await inflight;
  if (answer !== null) {
    lastKnown = { active: answer, at: Date.now() };
    memo = { active: answer, at: Date.now(), ttl: TTL_MS };
    return answer;
  }
  // The check failed: the last real answer stands; a failure isn't retried on every request
  const active = lastKnown && Date.now() - lastKnown.at < KEEP_MS ? lastKnown.active : true;
  memo = { active, at: Date.now(), ttl: RETRY_MS };
  return active;
}

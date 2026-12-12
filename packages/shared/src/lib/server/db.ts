import "server-only";
import postgres, { type Sql } from "postgres";
import { databaseSsl } from "@shared/lib/dbTls";

/**
 * Floresta's connection to the shared database (ADR-001 §4.2).
 *
 * It logs in as Floresta's own tenant role (t_floresta) through Supabase's
 * Supavisor pooler in transaction mode. RLS confines this role to Floresta's
 * rows, and it can only write orders through api.place_order_v1. The
 * service-role key is never used by this app. TLS is verified against
 * Supabase's root CA (lib/dbTls.ts).
 *
 *   TENANT_DATABASE_URL=postgres://t_floresta.<project-ref>:<password>@<region>.pooler.supabase.com:6543/postgres
 */

let client: Sql | null | undefined;

export function isDatabaseConfigured(): boolean {
  return !!process.env.TENANT_DATABASE_URL;
}

/** The shared client, or null when the database isn't configured (local design work). */
export function getDb(): Sql | null {
  if (client !== undefined) return client;
  const url = process.env.TENANT_DATABASE_URL;
  client = url
    ? postgres(url, {
        prepare: false, // Supavisor transaction mode has no prepared statements
        max: 5,
        idle_timeout: 20,
        connect_timeout: 10,
        ssl: databaseSsl(),
      })
    : null;
  return client;
}

/**
 * Runs `fn` on its own short-lived connection, closed afterwards. For "use cache"
 * functions: Next requires everything a cached function awaits to be created
 * inside it, and the shared pool would make one cache fill wait on a connection
 * another fill opened (dev reports it as "awaiting a promise created outside it").
 * Cache fills are rare (about once a minute), so the extra connect is cheap.
 * Returns null when the database isn't configured.
 */
export async function withDb<T>(fn: (sql: Sql) => Promise<T>): Promise<T | null> {
  const url = process.env.TENANT_DATABASE_URL;
  if (!url) return null;
  const sql = postgres(url, { prepare: false, max: 3, idle_timeout: 5, connect_timeout: 10, ssl: databaseSsl() });
  try {
    return await fn(sql);
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
}

/** Error raised by api.* functions: customer-safe message + machine code (HINT). */
export function databaseErrorInfo(err: unknown): { message: string; code: string } | null {
  if (err instanceof postgres.PostgresError && err.hint && /^[A-Z_]+$/.test(err.hint)) {
    return { message: err.message, code: err.hint };
  }
  return null;
}

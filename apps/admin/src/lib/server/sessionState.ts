import "server-only";
import { randomBytes } from "node:crypto";
import { getDb } from "@shared/lib/server/db";

/**
 * Server-side state of a portal session (database 1.23.0, private.admin_sessions).
 *
 * The cookie alone can't make a lock or a sign-out stick: a copy of an older cookie
 * would still say "unlocked". So the lock and the end of every portal session are
 * also recorded in the database, under a random session id kept in the cookie, and
 * read back on every request together with the member's current role and whether
 * the Supabase session behind it still exists.
 *
 * Whenever the database can't answer (not configured, older database, an error) the
 * portal works exactly as before from the cookie and Supabase Auth's own checks.
 */
export interface SessionState {
  ended: boolean;
  lockedAt: number | null;
  /** The member's role now; null = no longer a member */
  role: string | null;
  /** false = the Supabase session was ended (sign-out everywhere, user removed); null = unknown */
  authAlive: boolean | null;
}

export const newSid = () => randomBytes(18).toString("base64url");
export const validSid = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(v);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let missingSince = 0; // the database doesn't have the functions yet: ask again after a while

function missing(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { code?: string }).code === "42883";
}
function available(): boolean {
  return !missingSince || Date.now() - missingSince > 5 * 60_000;
}

export async function readSessionState(sid: string, uid: string, authSessionId: string | undefined): Promise<SessionState | null> {
  const sql = getDb();
  if (!sql || !available() || !UUID.test(uid)) return null;
  try {
    const auth = authSessionId && UUID.test(authSessionId) ? authSessionId : null;
    const [row] = await sql<{ s: { ended?: boolean; locked_at?: string | null; role?: string | null; auth_alive?: boolean | null } }[]>`
      select api.admin_session_check_v1(${sid}, ${uid}::uuid, ${auth}::uuid) as s`;
    missingSince = 0;
    const s = row?.s;
    if (!s) return null;
    const lockedAt = s.locked_at ? Date.parse(s.locked_at) : NaN;
    return {
      ended: s.ended === true,
      lockedAt: Number.isFinite(lockedAt) ? lockedAt : null,
      role: typeof s.role === "string" ? s.role : null,
      authAlive: typeof s.auth_alive === "boolean" ? s.auth_alive : null,
    };
  } catch (err) {
    if (missing(err)) missingSince = Date.now();
    else console.error("[admin] session state unavailable:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Records a lock (time), an unlock (null) or the end of a portal session. Best effort. */
export async function writeSessionState(sid: string, uid: string, lockedAt: number | null, end: boolean): Promise<void> {
  const sql = getDb();
  if (!sql || !available() || !UUID.test(uid)) return;
  try {
    const at = lockedAt === null ? null : new Date(lockedAt).toISOString();
    await sql`select api.admin_session_set_v1(${sid}, ${uid}::uuid, ${at}::timestamptz, ${end})`;
  } catch (err) {
    if (missing(err)) missingSince = Date.now();
    else console.error("[admin] session state not saved:", err instanceof Error ? err.message : err);
  }
}

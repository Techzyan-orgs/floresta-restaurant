import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";
import { clientIp, readJsonObject } from "@shared/lib/server/security";
import { cafeId, portalConfigured } from "./config";
import { AdminError, fromDbError } from "./errors";
import { allow } from "./rateLimit";
import {
  SESSION_COOKIE,
  cookieOptions,
  jwtClaims,
  remainingSeconds,
  sealSession,
  sessionConfigured,
  sessionExpired,
  unsealSession,
  withIdleLock,
  type AdminSession,
} from "./session";
import { anonClient, sessionClient, userClient } from "./supabase";

/**
 * THE way every /api/admin route is built (a test fails the build if a route isn't).
 * In this order, before the handler runs:
 *   1. same-site only: Sec-Fetch-Site, and for writes an Origin equal to this host and a JSON body;
 *   2. the encrypted session cookie: present, untampered, within its absolute lifetime;
 *   3. two-step: a session still waiting for its authenticator code reaches only the code step;
 *   4. idle lock: a locked session reaches only lock-safe routes (alerts, unlock, sign-out);
 *   5. Supabase tokens refreshed when close to expiry; the user re-validated with Supabase Auth
 *      (catches sign-out-everywhere, deleted users) at most every 30 s;
 *   6. membership of THIS cafe and the required role (the database enforces both again);
 *   7. rate limit per person (or per IP for sign-in routes);
 *   8. input checked against a strict schema (unknown fields refused).
 * Errors never expose internals (errors.ts). Responses are never cached.
 */
export type Role = "staff" | "manager" | "owner";
const RANK: Record<Role, number> = { staff: 1, manager: 2, owner: 3 };

export interface Member {
  id: string;
  email: string;
  role: Role;
  isManager: boolean;
  isOwner: boolean;
}

export interface Ctx<I> {
  req: NextRequest;
  input: I;
  ip: string | null;
  requestId: string;
  /** Present for member routes; for public routes only when the caller already has one */
  session: AdminSession | null;
  /** Member routes only */
  member: Member;
  /** Queries and api.* calls as the member (row-level security applies) */
  db: SupabaseClient;
  /** The cafe's default active outlet (the portal works on one outlet, as before) */
  branch: () => Promise<{ id: string; name: string }>;
  /** Replace (sign in, two-step done, tokens changed) or clear (sign out) the session cookie */
  setSession: (next: AdminSession | null) => void;
}

interface Options<I> {
  /** public: no session needed (sign-in steps). mfa: password accepted, code still due. member (default): fully signed in. */
  access?: "public" | "mfa" | "member";
  role?: Role;
  input?: z.ZodType<I>;
  /** Requests per window; by user (default) or by IP */
  limit?: { windowS: number; max: number; by?: "user" | "ip" };
  /** Reachable while the portal is locked (alerts, counts, unlock, sign-out) */
  allowLocked?: boolean;
  maxBody?: number;
}

type Handler<I> = (ctx: Ctx<I>) => Promise<unknown>;

const NO_STORE = { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache", "X-Content-Type-Options": "nosniff" };

export function adminGet<I = Record<string, never>>(options: Options<I>, handler: Handler<I>) {
  return build("GET", options, handler);
}
export function adminPost<I = Record<string, never>>(options: Options<I>, handler: Handler<I>) {
  return build("POST", options, handler);
}

/** Marker the route-coverage test looks for. */
export const ADMIN_ROUTE = Symbol.for("floresta.adminRoute");

function build<I>(method: "GET" | "POST", options: Options<I>, handler: Handler<I>) {
  const fn = async (req: NextRequest): Promise<NextResponse> => {
    const requestId = randomUUID().slice(0, 8);
    let cookie: { value: string | null } | null = null; // null = leave the cookie alone
    const respond = (status: number, body: unknown) => {
      const res = NextResponse.json(body, { status, headers: { ...NO_STORE, "X-Request-Id": requestId } });
      if (cookie) {
        if (cookie.value) res.cookies.set(SESSION_COOKIE, cookie.value, cookieOptions(remainingSecondsFor(cookie.value)));
        else res.cookies.set(SESSION_COOKIE, "", cookieOptions(0));
      }
      return res;
    };
    const fail = (e: AdminError) => respond(e.status, { error: e.message, code: e.code });

    try {
      if (!portalConfigured() || !sessionConfigured()) throw new AdminError(503, "The admin portal isn't configured yet.", "NOT_CONFIGURED");

      // 1. Same-site only
      if (req.method !== method) throw new AdminError(405, "Method not allowed.", "METHOD");
      const fetchSite = req.headers.get("sec-fetch-site");
      if (fetchSite && fetchSite !== "same-origin" && !(method === "GET" && fetchSite === "none")) {
        throw new AdminError(403, "Cross-site request blocked.", "CROSS_SITE");
      }
      if (method === "POST") {
        if (!sameOrigin(req)) throw new AdminError(403, "Cross-site request blocked.", "CROSS_SITE");
        if (!/^application\/json\b/i.test(req.headers.get("content-type") ?? "")) throw new AdminError(415, "Invalid request.", "CONTENT_TYPE");
      }

      const ip = clientIp(req);
      const access = options.access ?? "member";

      // 2–4. Session
      let session = unsealSession(req.cookies.get(SESSION_COOKIE)?.value);
      const now = Date.now();
      if (req.cookies.get(SESSION_COOKIE) && !session) cookie = { value: null }; // tampered or foreign: drop it
      if (session && sessionExpired(session, now)) {
        void revoke(session);
        session = null;
        cookie = { value: null };
      }
      if (access !== "public") {
        if (!session) throw new AdminError(401, "Please sign in again.", "SIGNED_OUT");
        if (access === "member" && session.mfaPending) throw new AdminError(401, "Enter the code from your authenticator app.", "MFA_REQUIRED");
        if (access === "mfa" && !session.mfaPending) throw new AdminError(400, "Two-step verification isn't waiting for a code.", "NO_MFA_PENDING");
      }

      let changed = false;
      if (session && access === "member") {
        const locked = withIdleLock(session, now);
        if (locked !== session) {
          session = locked;
          changed = true;
        }
        if (session.lockedAt !== null && !options.allowLocked) {
          cookie = { value: sealSession(session) };
          throw new AdminError(423, "The portal is locked. Enter your password to continue.", "LOCKED");
        }
        // Actions (and the idle-lock heartbeat, auth/activity) keep the portal unlocked; reads don't
        const active = method === "POST";
        if (active && session.lockedAt === null && now - session.seen > 30_000) {
          session = { ...session, seen: now };
          changed = true;
        }
      }

      // 5. Tokens and user
      if (session && access !== "public") {
        if (session.exp - now / 1000 < 120) {
          const refreshed = await refresh(session);
          if (!refreshed) {
            cookie = { value: null };
            throw new AdminError(401, "Please sign in again.", "SIGNED_OUT");
          }
          session = refreshed;
          changed = true;
        }
        if (!(await userValid(session.at, session.uid))) {
          cookie = { value: null };
          throw new AdminError(401, "Please sign in again.", "SIGNED_OUT");
        }
      }
      if (changed && session) cookie = { value: sealSession(session) };

      // 6. Membership and role
      const db = session ? userClient(session.at) : anonClient();
      let member: Member = { id: "", email: "", role: "staff", isManager: false, isOwner: false };
      if (access === "member" && session) {
        const role = await memberRole(db, session.uid, session.at);
        if (!role) {
          // Not (or no longer) a member, or two-step / subscription not satisfied: end this session
          void revoke(session);
          cookie = { value: null };
          throw new AdminError(403, "Your account doesn't have access to this cafe's portal.", "NOT_MEMBER");
        }
        if (RANK[role] < RANK[options.role ?? "staff"]) {
          throw new AdminError(403, options.role === "owner" ? "Only the owner can do this." : "Only a manager or the owner can do this.", options.role === "owner" ? "OWNER_REQUIRED" : "MANAGER_REQUIRED");
        }
        member = { id: session.uid, email: session.email, role, isManager: RANK[role] >= 2, isOwner: role === "owner" };
      }

      // 7. Rate limit
      const route = req.nextUrl.pathname.replace(/^\/api\/admin\//, "");
      const limit = options.limit ?? (method === "GET" ? { windowS: 60, max: 240 } : { windowS: 60, max: 60 });
      const who = limit.by === "ip" || !session ? `ip:${ip ?? "unknown"}` : `user:${session.uid}`;
      if (!(await allow(`${route}:${who}`, limit.windowS, limit.max))) throw new AdminError(429, "Too many requests. Please wait a minute and try again.", "RATE_LIMITED");

      // 8. Input
      let raw: unknown = {};
      if (method === "GET") {
        raw = Object.fromEntries(req.nextUrl.searchParams.entries());
      } else {
        const read = await readJsonObject(req, options.maxBody ?? 64_000);
        if ("status" in read) throw new AdminError(read.status, read.error, "BAD_BODY");
        raw = read.body;
      }
      let input = {} as I;
      if (options.input) {
        const parsed = options.input.safeParse(raw);
        if (!parsed.success) throw new AdminError(400, parsed.error.issues[0]?.message && !/^(Invalid|Expected|Unrecognized)/.test(parsed.error.issues[0].message) ? parsed.error.issues[0].message : "Invalid request.", "INVALID_INPUT");
        input = parsed.data;
      } else if (raw && typeof raw === "object" && Object.keys(raw).length > 0 && method === "POST") {
        throw new AdminError(400, "Invalid request.", "INVALID_INPUT");
      }

      let branchMemo: Promise<{ id: string; name: string }> | null = null;
      const ctx: Ctx<I> = {
        req,
        input,
        ip,
        requestId,
        session,
        member,
        db,
        branch: () => (branchMemo ??= defaultBranch(db)),
        setSession: (next) => {
          cookie = { value: next ? sealSession(next) : null };
        },
      };
      const result = await handler(ctx);
      return respond(200, result ?? { ok: true });
    } catch (err) {
      if (err instanceof AdminError) return fail(err);
      return fail(fromDbError(err, `${method} ${req.nextUrl.pathname}`));
    }
  };
  (fn as unknown as Record<symbol, boolean>)[ADMIN_ROUTE] = true;
  return fn;
}

function remainingSecondsFor(sealed: string): number {
  const s = unsealSession(sealed);
  return s ? remainingSeconds(s) : 0;
}

/** Writes must come from a page of this host: Origin's host equals the request's host. */
function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  return !!host && originHost === host;
}

// ---- Supabase token refresh and user validation -------------------------------------------

async function refresh(s: AdminSession): Promise<AdminSession | null> {
  const { data, error } = await anonClient().auth.refreshSession({ refresh_token: s.rt });
  if (error || !data.session) return null;
  return { ...s, at: data.session.access_token, rt: data.session.refresh_token, exp: data.session.expires_at ?? jwtClaims(data.session.access_token).exp ?? 0 };
}

const userCache = new Map<string, number>();
const hash = (v: string) => createHash("sha256").update(v).digest("base64url");

/** The token is genuine, unexpired, its session still exists (Supabase checks) and it belongs to this user. */
async function userValid(accessToken: string, uid: string): Promise<boolean> {
  const key = hash(accessToken);
  const at = userCache.get(key);
  if (at && Date.now() - at < 30_000) return true;
  const { data, error } = await anonClient().auth.getUser(accessToken);
  if (error || data.user?.id !== uid) return false;
  if (userCache.size > 1000) userCache.clear();
  userCache.set(key, Date.now());
  return true;
}

const roleCache = new Map<string, { role: Role | null; at: number }>();

/**
 * The member's role in THIS cafe. Reading the cafe row too goes through
 * private.auth_cafe_ids, which also requires two-step for members who use it and an
 * active subscription: without them the cafe isn't visible and access is refused.
 */
async function memberRole(db: SupabaseClient, uid: string, accessToken: string): Promise<Role | null> {
  const key = `${uid}:${hash(accessToken)}`;
  const hit = roleCache.get(key);
  if (hit && Date.now() - hit.at < 30_000) return hit.role;
  const [m, c] = await Promise.all([
    db.from("cafe_members").select("role").eq("cafe_id", cafeId()).eq("user_id", uid).maybeSingle(),
    db.from("cafes").select("id").eq("id", cafeId()).maybeSingle(),
  ]);
  if (m.error) throw fromDbError(m.error, "membership");
  if (c.error) throw fromDbError(c.error, "cafe");
  const r = m.data?.role;
  const role: Role | null = c.data && (r === "owner" || r === "manager" || r === "staff") ? r : null;
  if (roleCache.size > 1000) roleCache.clear();
  roleCache.set(key, { role, at: Date.now() });
  return role;
}

const branchCache = new Map<string, { value: { id: string; name: string }; at: number }>();

/** Same choice as before the rewrite: the default active outlet, else the first by sort order. */
async function defaultBranch(db: SupabaseClient): Promise<{ id: string; name: string }> {
  const key = cafeId();
  const hit = branchCache.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.value;
  const { data, error } = await db
    .from("branches")
    .select("id, name, is_default")
    .eq("cafe_id", key)
    .eq("status", "active")
    .order("is_default", { ascending: false })
    .order("sort_order")
    .limit(1);
  if (error) throw fromDbError(error, "branch");
  const b = data?.[0];
  if (!b) throw new AdminError(409, "This cafe has no active outlet yet. Run the provisioning SQL first.", "NO_BRANCH");
  const value = { id: b.id as string, name: b.name as string };
  branchCache.set(key, { value, at: Date.now() });
  return value;
}

/** Ends the Supabase session behind a portal session (best effort). */
export async function revoke(s: AdminSession): Promise<void> {
  try {
    const { client, error } = await sessionClient(s.at, s.rt);
    if (!error) await client.auth.signOut({ scope: "local" });
  } catch {
    // the session also ends on its own (absolute lifetime, refresh token revoked on next sign-in)
  }
}

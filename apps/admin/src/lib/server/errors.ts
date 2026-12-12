import "server-only";
import { randomUUID } from "node:crypto";

/**
 * Errors shown to staff. The database's api.* functions and guard triggers raise
 * messages written for staff, with a machine code in HINT (e.g. OWNER_REQUIRED,
 * INVALID_TRANSITION): those are passed on. Anything else (connection errors,
 * internal details, stack traces) is logged here with a reference and replaced by a
 * generic message, so nothing internal reaches the browser.
 */
export class AdminError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code = "ERROR"
  ) {
    super(message);
  }
}

interface DbErrorLike {
  message?: unknown;
  hint?: unknown;
  code?: unknown;
  details?: unknown;
}

const STAFF_HINT = /^[A-Z][A-Z0-9_]{2,40}$/;

/** A Supabase / PostgREST error → an AdminError safe to show. */
export function fromDbError(err: unknown, context: string): AdminError {
  const e = (err ?? {}) as DbErrorLike;
  const message = typeof e.message === "string" ? e.message : "";
  const hint = typeof e.hint === "string" ? e.hint : "";
  const code = typeof e.code === "string" ? e.code : "";
  if (STAFF_HINT.test(hint) && message && message.length <= 300) {
    const status = code === "42501" ? 403 : hint === "NOT_FOUND" ? 404 : 400;
    return new AdminError(status, message, hint);
  }
  if (code === "42501" || /row-level security/i.test(message)) {
    return new AdminError(403, "You don't have permission to do that.", "FORBIDDEN");
  }
  if (code === "23505") return new AdminError(409, "That already exists.", "DUPLICATE");
  if (code === "23503") return new AdminError(409, "Something else still uses this, so it can't be changed.", "IN_USE");
  if (code === "23514") return new AdminError(400, "Some of the values aren't allowed. Check the form and try again.", "INVALID");
  const ref = randomUUID().slice(0, 8);
  console.error(`[admin] ${context} failed (ref ${ref}):`, message || err, code || "", typeof e.details === "string" ? e.details : "");
  return new AdminError(500, `Something went wrong. Please try again (reference ${ref}).`, "SERVER_ERROR");
}

/** Throws the database error as an AdminError when there is one; otherwise returns the data. */
export function must<T>(res: { data: T; error: unknown }, context: string): T {
  if (res.error) throw fromDbError(res.error, context);
  return res.data;
}

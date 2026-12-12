import { adminPost } from "@/lib/server/adminRoute";

/** Locks the portal now ("Lock" button, or the browser noticed the idle time first). */
export const POST = adminPost({ allowLocked: true, limit: { windowS: 60, max: 30 } }, async ({ session, setSession }) => {
  const s = session!;
  if (s.lockedAt === null) setSession({ ...s, lockedAt: Date.now() });
  return { ok: true };
});

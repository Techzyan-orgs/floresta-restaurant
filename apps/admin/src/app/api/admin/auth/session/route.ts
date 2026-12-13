import { adminGet } from "@/lib/server/adminRoute";
import { withIdleLock } from "@/lib/server/session";

/** What the sign-in page needs to know about the current browser's session (no tokens, ever). */
export const GET = adminGet({ access: "public", limit: { windowS: 60, max: 60, by: "ip" } }, async ({ session }) => {
  if (!session) return { signedIn: false, mfaPending: false };
  const s = withIdleLock(session);
  return {
    signedIn: !s.mfaPending,
    mfaPending: s.mfaPending,
    locked: s.lockedAt !== null,
  };
});

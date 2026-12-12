import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { isMember, withTokens } from "@/lib/server/auth";
import { AdminError } from "@/lib/server/errors";
import { sessionClient } from "@/lib/server/supabase";

const Input = z.strictObject({ code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code.") });

/** Step 2 of sign-in (accounts with an authenticator app): the 6-digit code. 10 tries per 10 minutes. */
export const POST = adminPost({ access: "mfa", input: Input, limit: { windowS: 600, max: 10 } }, async ({ input, session, setSession }) => {
  const s = session!;
  if (!s.factorId) throw new AdminError(400, "Two-step verification isn't waiting for a code.", "NO_MFA_PENDING");
  const { client, error } = await sessionClient(s.at, s.rt);
  if (error) {
    setSession(null);
    throw new AdminError(401, "Please sign in again.", "SIGNED_OUT");
  }
  const { error: err } = await client.auth.mfa.challengeAndVerify({ factorId: s.factorId, code: input.code });
  if (err) throw new AdminError(400, "That code didn't work. Use the latest 6-digit code from your authenticator app.", "BAD_CODE");
  const { data } = await client.auth.getSession();
  if (!data.session) throw new AdminError(401, "Please sign in again.", "SIGNED_OUT");
  // A recovery session (password reset) keeps its permission to set the new password
  if (!s.recoveryUntil && !(await isMember(data.session.access_token, s.uid))) {
    await client.auth.signOut({ scope: "local" }).catch(() => undefined);
    setSession(null);
    throw new AdminError(403, "This account is not a staff member of this cafe.", "NOT_MEMBER");
  }
  setSession({ ...withTokens(s, data.session), mfaPending: false, factorId: null, seen: Date.now() });
  return { ok: true };
});

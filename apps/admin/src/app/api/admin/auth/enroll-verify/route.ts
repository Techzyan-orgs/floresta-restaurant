import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { withTokens } from "@/lib/server/auth";
import { AdminError } from "@/lib/server/errors";
import { forgetMfa } from "@/lib/server/mfaStatus";
import { sessionClient } from "@/lib/server/supabase";

const Input = z.strictObject({
  factorId: z.uuid(),
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code."),
});

/** Finishes adding an authenticator app with its first code. The session becomes two-step verified. */
export const POST = adminPost({ input: Input, limit: { windowS: 600, max: 10 } }, async ({ input, session, setSession }) => {
  const s = session!;
  const { client, error } = await sessionClient(s.at, s.rt);
  if (error) throw new AdminError(401, "Please sign in again.", "SIGNED_OUT");
  const { error: err } = await client.auth.mfa.challengeAndVerify({ factorId: input.factorId, code: input.code });
  if (err) throw new AdminError(400, "That code didn't work. Check the time on your phone and try the newest code.", "BAD_CODE");
  const { data } = await client.auth.getSession();
  forgetMfa(s.uid);
  if (data.session) setSession(withTokens(s, data.session));
  return { ok: true };
});

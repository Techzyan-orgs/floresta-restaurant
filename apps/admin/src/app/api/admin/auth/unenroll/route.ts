import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { verifyPassword } from "@/lib/server/auth";
import { AdminError } from "@/lib/server/errors";
import { forgetMfa } from "@/lib/server/mfaStatus";
import { jwtClaims } from "@/lib/server/session";
import { sessionClient } from "@/lib/server/supabase";

const Input = z.strictObject({
  factorId: z.uuid(),
  password: z.string().min(1, "Enter your password.").max(200),
  captchaToken: z.string().max(2048).optional().nullable(),
});

/**
 * Removes an authenticator app. Needs the password (checked here) AND a session that
 * passed two-step verification, so someone at an unlocked screen can't switch the
 * protection off.
 */
export const POST = adminPost({ input: Input, limit: { windowS: 600, max: 10 } }, async ({ input, member, session, ip }) => {
  const s = session!;
  if (jwtClaims(s.at).aal !== "aal2") throw new AdminError(403, "Sign out and sign in again with your authenticator code first.", "AAL2_REQUIRED");
  await verifyPassword(member.email, input.password, input.captchaToken, ip);
  const { client, error } = await sessionClient(s.at, s.rt);
  if (error) throw new AdminError(401, "Please sign in again.", "SIGNED_OUT");
  const { error: err } = await client.auth.mfa.unenroll({ factorId: input.factorId });
  if (err) throw new AdminError(400, err.message.slice(0, 200), "UNENROLL");
  forgetMfa(s.uid);
  return { ok: true };
});

import { z } from "zod";
import { adminPost, revoke } from "@/lib/server/adminRoute";
import { freshRecovery, newSession, pendingFactor } from "@/lib/server/auth";
import { AdminError } from "@/lib/server/errors";
import { sessionRules } from "@/lib/server/session";
import { sessionClient } from "@/lib/server/supabase";

const Jwt = z.string().min(20).max(4096).regex(/^[\w-]+\.[\w-]+\.[\w-]+$/);
const Input = z.strictObject({ accessToken: Jwt, refreshToken: z.string().min(8).max(512) });

/**
 * The password-reset email link lands on /admin/reset with Supabase's one-time
 * sign-in in the address bar (#access_token=…&type=recovery). The page hands it to
 * this server immediately and clears it from the address bar; from then on it lives
 * only in the encrypted session cookie.
 *
 * Accepted only when Supabase confirms the token AND the token itself records a
 * password-recovery sign-in from the last 15 minutes ("amr" claim, signed by
 * Supabase): an ordinary session can't be turned into a password-reset session.
 */
export const POST = adminPost({ access: "public", input: Input, limit: { windowS: 600, max: 10, by: "ip" } }, async ({ input, session: old, setSession }) => {
  if (!freshRecovery(input.accessToken)) throw new AdminError(400, "This link has expired or was already used. Ask for a new one from the sign-in page.", "LINK_INVALID");
  const { client, session, error } = await sessionClient(input.accessToken, input.refreshToken);
  if (error || !session || !freshRecovery(session.access_token)) {
    throw new AdminError(400, "This link has expired or was already used. Ask for a new one from the sign-in page.", "LINK_INVALID");
  }
  if (old) void revoke(old);
  const factorId = await pendingFactor(client);
  setSession(newSession(session, { factorId, recoveryUntil: Date.now() + sessionRules().recoveryMs }));
  return { mfa: !!factorId };
});

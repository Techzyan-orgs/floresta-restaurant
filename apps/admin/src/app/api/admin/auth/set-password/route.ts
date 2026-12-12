import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { withTokens } from "@/lib/server/auth";
import { AdminError } from "@/lib/server/errors";
import { sessionClient } from "@/lib/server/supabase";
import { passwordRule } from "@/lib/server/passwordRule";

const Input = z.strictObject({ password: passwordRule });

/**
 * Sets a new password from a password-reset link (auth/recovery). Only a recovery
 * session that has passed its two-step code (if any) and is less than 15 minutes old
 * may do this without the current password. Every other session of the account is
 * signed out.
 */
export const POST = adminPost({ access: "public", input: Input, limit: { windowS: 600, max: 10, by: "ip" } }, async ({ input, session, setSession }) => {
  if (!session || session.mfaPending || !session.recoveryUntil || session.recoveryUntil < Date.now()) {
    throw new AdminError(403, "This link has expired. Ask for a new one from the sign-in page.", "LINK_INVALID");
  }
  const { client, error } = await sessionClient(session.at, session.rt);
  if (error) throw new AdminError(403, "This link has expired. Ask for a new one from the sign-in page.", "LINK_INVALID");
  const { error: err } = await client.auth.updateUser({ password: input.password });
  if (err) throw new AdminError(400, /same/i.test(err.message) ? "Choose a password you haven't used here before." : err.message.slice(0, 200), "PASSWORD_REJECTED");
  await client.auth.signOut({ scope: "others" }).catch(() => undefined);
  const { data } = await client.auth.getSession();
  const next = data.session ? withTokens(session, data.session) : session;
  setSession({ ...next, recoveryUntil: null, seen: Date.now(), iat: Date.now() });
  return { ok: true };
});

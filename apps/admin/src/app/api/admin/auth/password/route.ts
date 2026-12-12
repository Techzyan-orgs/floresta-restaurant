import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { verifyPassword, withTokens } from "@/lib/server/auth";
import { AdminError } from "@/lib/server/errors";
import { passwordRule } from "@/lib/server/passwordRule";
import { sessionClient } from "@/lib/server/supabase";

const Input = z.strictObject({
  current: z.string().min(1, "Enter your current password.").max(200),
  next: passwordRule,
  captchaToken: z.string().max(2048).optional().nullable(),
});

/**
 * Changes the password of the signed-in member. The current password is checked HERE,
 * on the server: the browser holds no token, so this check can't be skipped by calling
 * Supabase directly. Every other session of the account is signed out.
 */
export const POST = adminPost({ input: Input, limit: { windowS: 600, max: 10 } }, async ({ input, member, session, ip, setSession }) => {
  if (input.next === input.current) throw new AdminError(400, "Choose a password you haven't used here before.", "SAME_PASSWORD");
  await verifyPassword(member.email, input.current, input.captchaToken, ip).catch((err) => {
    if (err instanceof AdminError && err.code === "BAD_PASSWORD") throw new AdminError(401, "Your current password isn't right.", "BAD_PASSWORD");
    throw err;
  });
  const s = session!;
  const { client, error } = await sessionClient(s.at, s.rt);
  if (error) throw new AdminError(401, "Please sign in again.", "SIGNED_OUT");
  const { error: err } = await client.auth.updateUser({ password: input.next });
  if (err) throw new AdminError(400, /same/i.test(err.message) ? "Choose a password you haven't used here before." : err.message.slice(0, 200), "PASSWORD_REJECTED");
  await client.auth.signOut({ scope: "others" }).catch(() => undefined);
  const { data } = await client.auth.getSession();
  if (data.session) setSession(withTokens(s, data.session));
  return { ok: true };
});

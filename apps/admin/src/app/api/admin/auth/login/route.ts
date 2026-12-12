import { z } from "zod";
import { adminPost, revoke } from "@/lib/server/adminRoute";
import { emailKey, isMember, newSession, passwordSignIn, pendingFactor } from "@/lib/server/auth";
import { AdminError } from "@/lib/server/errors";
import { allow } from "@/lib/server/rateLimit";

const Input = z.strictObject({
  email: z.string().trim().min(3).max(254).email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password.").max(200),
  captchaToken: z.string().max(2048).optional().nullable(),
});

/**
 * Step 1 of sign-in. On success the session cookie is set; when the account uses an
 * authenticator app the session only reaches the code step (auth/mfa) until then.
 * Limits: 10 attempts per 10 minutes per IP and 5 per 10 minutes per email address.
 */
export const POST = adminPost({ access: "public", input: Input, limit: { windowS: 600, max: 10, by: "ip" } }, async ({ input, ip, session: old, setSession }) => {
  if (!(await allow(`login:email:${emailKey(input.email)}`, 600, 5))) {
    throw new AdminError(429, "Too many attempts for this account. Please wait 10 minutes and try again.", "RATE_LIMITED");
  }
  if (old) void revoke(old);
  const { client, session } = await passwordSignIn(input.email, input.password, input.captchaToken, ip);
  if (!(await isMember(session.access_token, session.user.id))) {
    await client.auth.signOut({ scope: "local" }).catch(() => undefined);
    setSession(null);
    throw new AdminError(403, "This account is not a staff member of this cafe.", "NOT_MEMBER");
  }
  const factorId = await pendingFactor(client);
  setSession(newSession(session, { factorId }));
  return { mfa: !!factorId };
});

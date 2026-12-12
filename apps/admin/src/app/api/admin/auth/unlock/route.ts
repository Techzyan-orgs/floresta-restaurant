import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { verifyPassword } from "@/lib/server/auth";

const Input = z.strictObject({
  password: z.string().min(1, "Enter your password.").max(200),
  captchaToken: z.string().max(2048).optional().nullable(),
});

/** Unlocks the portal with the member's password (checked on the server). 10 tries per 10 minutes. */
export const POST = adminPost({ allowLocked: true, input: Input, limit: { windowS: 600, max: 10 } }, async ({ input, member, session, ip, setSession }) => {
  await verifyPassword(member.email, input.password, input.captchaToken, ip);
  setSession({ ...session!, lockedAt: null, seen: Date.now() });
  return { ok: true };
});

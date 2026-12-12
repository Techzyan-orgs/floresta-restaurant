import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { botCheck, emailKey } from "@/lib/server/auth";
import { AdminError } from "@/lib/server/errors";
import { allow } from "@/lib/server/rateLimit";
import { anonClient } from "@/lib/server/supabase";

const Input = z.strictObject({
  email: z.string().trim().min(3).max(254).email("Enter the email address you sign in with."),
  captchaToken: z.string().max(2048).optional().nullable(),
});

/**
 * Sends a password-reset link (Supabase Auth email) that opens /admin/reset on this host.
 * The answer is the same whether or not the address has an account, so the form can't
 * be used to find out which emails are staff accounts. Limits: 5 per 10 minutes per IP,
 * 3 per hour per address.
 */
export const POST = adminPost({ access: "public", input: Input, limit: { windowS: 600, max: 5, by: "ip" } }, async ({ input, ip, req }) => {
  const done = { ok: true };
  if (!(await allow(`forgot:email:${emailKey(input.email)}`, 3600, 3))) return done;
  const supabaseToken = await botCheck(input.captchaToken, ip);
  const origin = req.headers.get("origin")!; // verified equal to this host by the route wrapper
  const { error } = await anonClient().auth.resetPasswordForEmail(input.email, { redirectTo: `${origin}/admin/reset`, captchaToken: supabaseToken });
  if (error && /captcha/i.test(error.message)) throw new AdminError(400, "Please complete the security check.", "CAPTCHA");
  if (error && /rate limit/i.test(error.message)) throw new AdminError(429, "Too many reset emails. Please wait a while and try again.", "RATE_LIMITED");
  if (error) console.warn("[admin] reset request:", error.message);
  return done;
});

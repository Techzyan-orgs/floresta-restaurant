import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { verifyPassword } from "@/lib/server/auth";
import { AdminError } from "@/lib/server/errors";
import { sessionClient } from "@/lib/server/supabase";

const Input = z.strictObject({
  password: z.string().min(1, "Enter your password.").max(200),
  captchaToken: z.string().max(2048).optional().nullable(),
});

/**
 * Starts adding an authenticator app: returns the QR code (SVG data URI) and the
 * secret to type in by hand. Needs the password (checked here, as for removing one),
 * so someone at an unlocked screen can't bind their own phone to this account.
 * Half-finished earlier attempts are cleared first (Supabase allows only a few
 * unverified factors).
 */
export const POST = adminPost({ input: Input, limit: { windowS: 600, max: 10 } }, async ({ input, member, session, ip }) => {
  await verifyPassword(member.email, input.password, input.captchaToken, ip);
  const { client, error } = await sessionClient(session!.at, session!.rt);
  if (error) throw new AdminError(401, "Please sign in again.", "SIGNED_OUT");
  const { data: list } = await client.auth.mfa.listFactors();
  for (const f of (list?.all ?? []).filter((x) => x.status !== "verified")) await client.auth.mfa.unenroll({ factorId: f.id }).catch(() => undefined);
  const { data, error: err } = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}` });
  if (err || !data) throw new AdminError(400, err?.message.slice(0, 200) ?? "Couldn't start the set-up. Please try again.", "ENROLL");
  return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
});

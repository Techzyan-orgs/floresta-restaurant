import { adminPost } from "@/lib/server/adminRoute";
import { AdminError } from "@/lib/server/errors";
import { sessionClient } from "@/lib/server/supabase";

/**
 * Starts adding an authenticator app: returns the QR code (SVG data URI) and the
 * secret to type in by hand. Half-finished earlier attempts are cleared first
 * (Supabase allows only a few unverified factors).
 */
export const POST = adminPost({ limit: { windowS: 600, max: 10 } }, async ({ session }) => {
  const { client, error } = await sessionClient(session!.at, session!.rt);
  if (error) throw new AdminError(401, "Please sign in again.", "SIGNED_OUT");
  const { data: list } = await client.auth.mfa.listFactors();
  for (const f of (list?.all ?? []).filter((x) => x.status !== "verified")) await client.auth.mfa.unenroll({ factorId: f.id }).catch(() => undefined);
  const { data, error: err } = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}` });
  if (err || !data) throw new AdminError(400, err?.message.slice(0, 200) ?? "Couldn't start the set-up. Please try again.", "ENROLL");
  return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
});

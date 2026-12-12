import { adminGet } from "@/lib/server/adminRoute";
import { AdminError } from "@/lib/server/errors";
import { sessionClient } from "@/lib/server/supabase";

/** The member's authenticator apps (two-step verification). */
export const GET = adminGet({}, async ({ session }) => {
  const { client, error } = await sessionClient(session!.at, session!.rt);
  if (error) throw new AdminError(401, "Please sign in again.", "SIGNED_OUT");
  const { data, error: err } = await client.auth.mfa.listFactors();
  if (err) throw new AdminError(502, "Couldn't load your authenticator apps. Please try again.", "FACTORS");
  return {
    factors: (data?.totp ?? []).map((f) => ({ id: f.id, friendly_name: f.friendly_name ?? null, status: f.status, created_at: f.created_at })),
  };
});

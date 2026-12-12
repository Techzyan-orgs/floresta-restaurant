import { z } from "zod";
import { adminPost, revoke } from "@/lib/server/adminRoute";
import { sessionClient } from "@/lib/server/supabase";

const Input = z.strictObject({ everywhere: z.boolean().optional() });

/**
 * Signs out: ends the Supabase session behind the portal session (its refresh token
 * stops working) and deletes the cookie. { everywhere: true } also ends every other
 * session of this account. Works in any state (locked, waiting for a code).
 */
export const POST = adminPost({ access: "public", input: Input, limit: { windowS: 60, max: 20, by: "ip" } }, async ({ input, session, setSession }) => {
  if (session) {
    if (input.everywhere) {
      const { client, error } = await sessionClient(session.at, session.rt);
      if (!error) await client.auth.signOut({ scope: "global" }).catch(() => undefined);
    } else {
      await revoke(session);
    }
  }
  setSession(null);
  return { ok: true };
});

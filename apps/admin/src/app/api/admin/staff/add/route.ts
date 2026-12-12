import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId, supabaseAnonKey, supabaseUrl } from "@/lib/server/config";
import { AdminError } from "@/lib/server/errors";

const Input = z.strictObject({
  email: z.string().trim().toLowerCase().min(3).max(254).email("Enter a valid email address."),
  role: z.enum(["owner", "manager", "staff"]),
  name: z.string().trim().min(1, "Enter their name.").max(60),
});

/**
 * Adds someone to the team (owners), through the Supabase Edge Function
 * "staff-accounts", called with the owner's own token (it checks the owner again and
 * holds the only service-role key, inside Supabase). When a login is created, its
 * temporary password comes back ONCE, to hand over; it is never logged here.
 */
export const POST = adminPost({ role: "owner", input: Input, limit: { windowS: 3600, max: 30 } }, async ({ input, session }) => {
  let res: Response;
  try {
    res = await fetch(`${supabaseUrl()}/functions/v1/staff-accounts`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session!.at}`, apikey: supabaseAnonKey(), "Content-Type": "application/json" },
      body: JSON.stringify({ cafe_id: cafeId(), email: input.email, role: input.role, name: input.name }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new AdminError(502, "Couldn't reach the account service. Please try again.", "EDGE_UNREACHABLE");
  }
  const body = (await res.json().catch(() => null)) as { account_created?: boolean; temporary_password?: string | null; error?: string } | null;
  if (!res.ok) {
    if (res.status === 404 && !body?.error) {
      throw new AdminError(409, "Team management isn't switched on in the database yet. Deploy the staff-accounts Edge Function (see the Cafe Platform Database README).", "NOT_DEPLOYED");
    }
    throw new AdminError(res.status >= 500 ? 502 : 400, typeof body?.error === "string" ? body.error.slice(0, 300) : "Couldn't add them to the team. Please try again.", "STAFF_ADD");
  }
  return { account_created: !!body?.account_created, temporary_password: body?.temporary_password ?? null };
});

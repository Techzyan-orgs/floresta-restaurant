import { z } from "zod";
import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";

const Input = z.strictObject({ limit: z.enum(["5", "100"]).default("5") });

/**
 * IDs of this outlet's newest orders, newest first: the portal compares them with what
 * it has already announced (new-order chime, safety-net poll). IDs only, so it is
 * reachable while the portal is locked and the chime keeps ringing.
 */
export const GET = adminGet({ allowLocked: true, input: Input, limit: { windowS: 60, max: 120 } }, async ({ db, input, branch }) => {
  const b = await branch();
  const rows = must(
    await db.from("orders").select("id").eq("cafe_id", cafeId()).eq("branch_id", b.id).order("created_at", { ascending: false }).limit(Number(input.limit)),
    "recent orders"
  );
  return { ids: (rows ?? []).map((r) => r.id as string) };
});

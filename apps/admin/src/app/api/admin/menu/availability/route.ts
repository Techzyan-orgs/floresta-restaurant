import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { ItemId } from "@/lib/server/schemas";

const Input = z.strictObject({ itemId: ItemId, available: z.boolean() });

/** Sold out / back in stock at THIS outlet (staff may do this; api.set_item_availability_v2 checks). */
export const POST = adminPost({ input: Input }, async ({ db, input, branch }) => {
  const b = await branch();
  return must(
    await db.schema("api").rpc("set_item_availability_v2", { p_cafe_id: cafeId(), p_branch_id: b.id, p_item_id: input.itemId, p_available: input.available }),
    "availability"
  );
});

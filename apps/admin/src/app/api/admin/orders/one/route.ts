import { z } from "zod";
import { ORDER_COLUMNS } from "@/lib/admin/types";
import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({ id: Uuid });

/** One order (the new-order alert card). Row-level security decides whether this member may see it. */
export const GET = adminGet({ input: Input }, async ({ db, input }) => {
  const order = must(await db.from("orders").select(ORDER_COLUMNS).eq("cafe_id", cafeId()).eq("id", input.id).maybeSingle(), "order");
  return { order };
});

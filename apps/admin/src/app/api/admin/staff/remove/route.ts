import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({ userId: Uuid });

/** Takes someone's access away (owners; owners themselves can't be removed from the portal). */
export const POST = adminPost({ role: "owner", input: Input }, async ({ db, input }) => {
  return must(await db.schema("api").rpc("remove_cafe_member_v1", { p_cafe_id: cafeId(), p_user_id: input.userId }), "remove team member");
});

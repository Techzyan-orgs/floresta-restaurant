import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";

const Input = z.strictObject({
  email: z.string().trim().min(3).max(254),
  role: z.enum(["owner", "manager", "staff"]),
  name: z.string().trim().min(1, "Enter their name.").max(60),
});

/** Changes a team member's role or name (owners; api.set_cafe_member_v2 checks again, owners are protected). */
export const POST = adminPost({ role: "owner", input: Input }, async ({ db, input }) => {
  return must(await db.schema("api").rpc("set_cafe_member_v2", { p_cafe_id: cafeId(), p_email: input.email, p_role: input.role, p_name: input.name }), "team member");
});

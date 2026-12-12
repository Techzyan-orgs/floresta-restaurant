import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { AdminError, fromDbError } from "@/lib/server/errors";

/** Staff page (owners): everyone with access, and the staff discount limit. */
export const GET = adminGet({ role: "owner" }, async ({ db }) => {
  const id = cafeId();
  const [members, settings] = await Promise.all([
    db.schema("api").rpc("list_cafe_members_v2", { p_cafe_id: id }),
    db.from("cafe_settings").select("staff_max_discount_pct").eq("cafe_id", id).maybeSingle(),
  ]);
  if (members.error) {
    if (/could not find the function|does not exist/i.test(members.error.message)) {
      throw new AdminError(409, "Team management isn't switched on in the database yet. Run migrations 20261206000011_staff_management.sql and 20261207000012_team_names_staff_discounts.sql, and deploy the staff-accounts Edge Function (see the Cafe Platform Database README).", "MIGRATION_NEEDED");
    }
    throw fromDbError(members.error, "team");
  }
  return {
    members: members.data ?? [],
    discountLimit: !settings.error && settings.data ? Number(settings.data.staff_max_discount_pct) : null,
  };
});

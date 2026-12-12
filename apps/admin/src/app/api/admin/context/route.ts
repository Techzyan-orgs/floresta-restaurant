import { BRANCH_SETTINGS_COLUMNS, type BranchSettingsRow } from "@shared/lib/branchSettings";
import { DEFAULT_WORKFLOW, type Workflow } from "@/lib/admin/types";
import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { AdminError, must } from "@/lib/server/errors";
import { eventTopic } from "@/lib/server/events";
import { sessionClient } from "@/lib/server/supabase";

/**
 * Everything the portal shell needs after sign-in: who is signed in and their role,
 * the cafe and outlet, the outlet's settings, the order workflow, and the live-alert
 * channel. Reachable while locked (the lock screen shows the email and counts).
 */
export const GET = adminGet({ allowLocked: true }, async ({ db, member, session, branch }) => {
  const id = cafeId();
  const b = await branch();
  const [cafe, settings, bs, factors, topic, billing] = await Promise.all([
    db.from("cafes").select("id, name, timezone").eq("id", id).maybeSingle(),
    db.from("cafe_settings").select("display_name, order_workflow").eq("cafe_id", id).maybeSingle(),
    db.from("branch_settings").select(BRANCH_SETTINGS_COLUMNS).eq("cafe_id", id).eq("branch_id", b.id).maybeSingle(),
    sessionClient(session!.at, session!.rt).then(({ client, error }) => (error ? null : client.auth.mfa.listFactors())),
    eventTopic(db),
    // Migration 0023; before it the columns don't exist and both stay off
    db.from("cafe_settings").select("gst_inclusive, invoice_on_demand").eq("cafe_id", id).maybeSingle(),
  ]);
  const c = must(cafe, "cafe");
  const s = must(settings, "cafe settings") as { display_name: string | null; order_workflow: Workflow | null } | null;
  const branchSettings = must(bs, "branch settings") as BranchSettingsRow | null;
  if (!c) throw new AdminError(403, "Your account doesn't have access to this cafe's portal.", "NOT_MEMBER");
  if (!branchSettings) throw new AdminError(409, "Outlet settings are missing. Run the provisioning SQL first.", "NO_BRANCH_SETTINGS");
  const flow = s?.order_workflow;
  return {
    user: { id: member.id, email: member.email },
    role: member.role,
    mfaEnabled: !!factors?.data?.totp?.some((f) => f.status === "verified"),
    cafe: { id: c.id as string, name: s?.display_name || (c.name as string), timezone: (c.timezone as string) ?? "Asia/Kolkata" },
    branch: b,
    branchSettings,
    workflow: flow?.transitions ? flow : DEFAULT_WORKFLOW,
    billing: {
      gstInclusive: !billing.error && billing.data?.gst_inclusive === true,
      invoiceOnDemand: !billing.error && billing.data?.invoice_on_demand === true,
      /** Part payments, custom orders and "Generate bill" exist (migration 0023 has run) */
      ready: !billing.error,
    },
    locked: session!.lockedAt !== null,
    events: topic,
  };
});

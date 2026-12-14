import { BRANCH_SETTINGS_COLUMNS, type BranchSettingsRow } from "@shared/lib/branchSettings";
import { isGstin } from "@/lib/admin/billing";
import { DEFAULT_WORKFLOW, type Workflow } from "@/lib/admin/types";
import { site } from "@shared/config/site";
import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { AdminError, must } from "@/lib/server/errors";
import { eventTopic } from "@/lib/server/events";
import { mfaEnabled } from "@/lib/server/mfaStatus";

/**
 * Everything the portal shell needs after sign-in: who is signed in and their role,
 * the cafe and outlet, the outlet's settings, the order workflow, and the live-alert
 * channel. Reachable while locked (the lock screen shows the email and counts).
 */
export const GET = adminGet({ allowLocked: true }, async ({ db, member, session, branch }) => {
  const id = cafeId();
  const b = await branch();
  const readGstin = () => db.from("branch_settings").select("gstin").eq("cafe_id", id).eq("branch_id", b.id).maybeSingle();
  const [cafe, settings, bs, mfaOn, topic, billing, contract, firstGst] = await Promise.all([
    db.from("cafes").select("id, name, timezone").eq("id", id).maybeSingle(),
    db.from("cafe_settings").select("display_name, order_workflow").eq("cafe_id", id).maybeSingle(),
    db.from("branch_settings").select(BRANCH_SETTINGS_COLUMNS).eq("cafe_id", id).eq("branch_id", b.id).maybeSingle(),
    mfaEnabled(session!).catch(() => false),
    eventTopic(db),
    // Migration 0023; before it the columns don't exist and both stay off
    db.from("cafe_settings").select("gst_inclusive, invoice_on_demand").eq("cafe_id", id).maybeSingle(),
    // Contract version (no failed query in the logs when an older database lacks a feature)
    db.schema("api").rpc("contract_info"),
    // The outlet's own GSTIN for bills (owner-only setting); read on its own so nothing else depends on it
    readGstin(),
  ]);
  // A failed read is retried once, then reported as "unknown": never shown as "no GSTIN saved"
  const gst = firstGst.error ? await readGstin() : firstGst;
  if (gst.error) console.error("[context] couldn't read the outlet GSTIN:", gst.error.message);
  const outletGstin = !gst.error && typeof gst.data?.gstin === "string" ? gst.data.gstin.trim().toUpperCase() : "";
  const version = String((contract.data as { version?: string } | null)?.version ?? "0.0.0").split(".").map(Number);
  const atLeast = (maj: number, min: number) => version[0] > maj || (version[0] === maj && version[1] >= min);
  const c = must(cafe, "cafe");
  const s = must(settings, "cafe settings") as { display_name: string | null; order_workflow: Workflow | null } | null;
  const branchSettings = must(bs, "branch settings") as BranchSettingsRow | null;
  if (!c) throw new AdminError(403, "Your account doesn't have access to this cafe's portal.", "NOT_MEMBER");
  if (!branchSettings) throw new AdminError(409, "Outlet settings are missing. Run the provisioning SQL first.", "NO_BRANCH_SETTINGS");
  const flow = s?.order_workflow;
  return {
    user: { id: member.id, email: member.email },
    role: member.role,
    mfaEnabled: mfaOn,
    cafe: { id: c.id as string, name: s?.display_name || (c.name as string), timezone: (c.timezone as string) ?? "Asia/Kolkata" },
    branch: b,
    branchSettings,
    workflow: flow?.transitions ? flow : DEFAULT_WORKFLOW,
    billing: {
      gstInclusive: !billing.error && billing.data?.gst_inclusive === true,
      invoiceOnDemand: !billing.error && billing.data?.invoice_on_demand === true,
      /** Part payments, custom orders and "Generate bill" exist (migration 0023 has run) */
      ready: !billing.error,
      /** SAC codes, business customers, credit notes and the GSTR-1 summary (migration 0025) */
      gstDocs: !billing.error && atLeast(1, 20),
      /** Staff may create custom orders (migration 0026; before it, managers and owners only) */
      customForStaff: !billing.error && atLeast(1, 21),
      /** "In use" holds and the changed-order check (migration 0027) */
      holds: atLeast(1, 22),
      /** GSTIN printed on bills: the outlet's, else the site's; null = no valid GSTIN (no "Tax invoice") */
      supplierGstin: isGstin(outletGstin) ? outletGstin : isGstin(site.legal.gstin ?? "") ? site.legal.gstin.trim().toUpperCase() : null,
      /** The outlet's own GSTIN as saved in the database (null = none) */
      outletGstin: isGstin(outletGstin) ? outletGstin : null,
      /** The database charges GST only with the outlet's GSTIN (migration 0031) */
      gstinRequired: atLeast(1, 26),
      /** The GSTIN couldn't be read just now (outletGstin is then null but NOT "none saved") */
      gstinUnknown: !!gst.error,
      /** Counter orders can be edited until billed, and orders entered for an earlier time (migration 0033) */
      orderEdits: atLeast(1, 27),
    },
    locked: session!.lockedAt !== null,
    events: topic,
  };
});

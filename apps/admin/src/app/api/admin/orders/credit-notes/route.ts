import { z } from "zod";
import type { CreditNoteRow } from "@/lib/admin/types";
import { adminGet, adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/schemas";

const List = z.strictObject({ orderId: Uuid });

/** Credit notes issued against one order's invoice, oldest first. */
export const GET = adminGet({ input: List }, async ({ db, input }) => {
  const rows = must(
    await db
      .from("credit_notes")
      .select("id, note_no, invoice_no, reason, amount, gst, created_by_name, created_at")
      .eq("cafe_id", cafeId())
      .eq("order_id", input.orderId)
      .order("created_at", { ascending: true }),
    "credit notes"
  );
  return { creditNotes: (rows ?? []) as CreditNoteRow[] };
});

const Create = z.strictObject({
  orderId: Uuid,
  reason: z.string().trim().min(2).max(200),
  /** Absent = everything still uncredited */
  amount: z.number().positive().max(10_000_000).optional(),
  idempotency_key: z.string().regex(/^[A-Za-z0-9_.:-]{8,100}$/),
});

/** Issues a credit note against the generated bill (managers; at most what is still uncredited). */
export const POST = adminPost({ input: Create, role: "manager" }, async ({ db, input }) => {
  const { orderId, ...p } = input;
  return must(await db.schema("api").rpc("create_credit_note_v1", { p_cafe_id: cafeId(), p_order_id: orderId, p }), "credit note");
});

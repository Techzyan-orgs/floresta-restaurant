import { z } from "zod";
import { adminGet, adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";

/** Whether GST is added to website orders (cafe-wide; null = migration 0016 not run yet). */
export const GET = adminGet({}, async ({ db }) => {
  const { data, error } = await db.from("cafe_settings").select("web_orders_gst").eq("cafe_id", cafeId()).maybeSingle();
  return { webGst: error || !data ? null : !!(data as { web_orders_gst: boolean }).web_orders_gst };
});

const Input = z.strictObject({ enabled: z.boolean() });

/** Owner only: switch GST on website orders on or off (api.set_web_orders_gst_v1, audited). */
export const POST = adminPost({ role: "owner", input: Input }, async ({ db, input }) => {
  return must(await db.schema("api").rpc("set_web_orders_gst_v1", { p_cafe_id: cafeId(), p_enabled: input.enabled }), "web GST");
});

import { adminPost } from "@/lib/server/adminRoute";

/**
 * Heartbeat from the idle lock while someone is using the screen (at most every few
 * minutes): keeps the server-side idle lock in step with real use. The route wrapper
 * records the activity; nothing else happens.
 */
export const POST = adminPost({ limit: { windowS: 60, max: 30 } }, async () => ({ ok: true }));

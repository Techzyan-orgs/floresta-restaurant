import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cafeId, supabaseAnonKey, supabaseUrl } from "./config";

export interface EventChannel {
  /** Public project URL and publishable key: not secrets (Supabase designs them to be public) */
  url: string;
  key: string;
  /** The cafe's secret alert channel name (rotates daily and when a member is removed) */
  topic: string;
}

/**
 * Live order / booking alerts without any sign-in token in the browser (migration 0020):
 * the database broadcasts { kind, id, branch_id, op } (no names, no amounts) on a
 * private Realtime channel whose name is a random secret. Only members get the name,
 * from this server; the browser then listens with the public key alone and fetches the
 * details through the portal's API. Nobody can send on the channel.
 * null = the database doesn't have migration 0020 yet (the portal falls back to polling).
 */
export async function eventTopic(db: SupabaseClient): Promise<EventChannel | null> {
  const { data, error } = await db.schema("api").rpc("event_topic_v1", { p_cafe_id: cafeId() });
  if (error || typeof data !== "string" || !/^cafe-events:[0-9a-f-]{36}:[0-9a-f]{48}$/.test(data)) {
    if (error && !/event_topic_v1|could not find/i.test(error.message)) console.error("[admin] event topic:", error.message);
    return null;
  }
  return { url: supabaseUrl(), key: supabaseAnonKey(), topic: data };
}

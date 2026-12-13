import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PHOTO_BUCKET } from "@/lib/admin/photoUrl";
import { cafeId } from "./config";
import { fetchAll } from "./fetchAll";

/**
 * Removes this cafe's uploaded photos that nothing uses any more (a photo replaced on
 * a dish, or uploaded and never saved). Careful on purpose:
 *   - only files older than a day (an upload whose dish form is still open is kept);
 *   - a photo is "used" if ANY dish (removed dishes too: they can be restored) or
 *     category points to it;
 *   - if anything can't be read completely, nothing is removed.
 * Runs after a photo upload, at most once an hour per server instance, best effort.
 */
const EVERY_MS = 3_600_000;
const MIN_AGE_MS = 24 * 3_600_000;
const MAX_REMOVE = 100;
let lastRun = 0;

const MARK = `/${PHOTO_BUCKET}/`;
/** "<cafe>/<file>.webp" from a stored photo URL, or null for site paths and anything else */
export function photoPath(url: string | null | undefined): string | null {
  if (!url) return null;
  const at = url.indexOf(MARK);
  if (at < 0) return null;
  try {
    return decodeURIComponent(url.slice(at + MARK.length).split(/[?#]/)[0]);
  } catch {
    return null;
  }
}

/** Unused photo paths among the listed files (pure, for tests). */
export function unusedPhotos(files: { name: string; created_at?: string | null; id?: string | null }[], folder: string, used: Set<string>, now = Date.now()): string[] {
  return files
    .filter((f) => f.id && f.created_at && now - Date.parse(f.created_at) > MIN_AGE_MS)
    .map((f) => `${folder}/${f.name}`)
    .filter((p) => !used.has(p))
    .slice(0, MAX_REMOVE);
}

export function shouldSweep(now = Date.now()): boolean {
  if (now - lastRun < EVERY_MS) return false;
  lastRun = now;
  return true;
}

export async function sweepPhotos(db: SupabaseClient): Promise<void> {
  try {
    const folder = cafeId();
    const listed = await db.storage.from(PHOTO_BUCKET).list(folder, { limit: 1000, sortBy: { column: "created_at", order: "asc" } });
    if (listed.error || !listed.data?.length) return;

    const used = new Set<string>();
    const [items, cats] = await Promise.all([
      fetchAll<{ id: string; image_url: string | null }>(
        (from, to) => db.from("menu_items").select("id, image_url").eq("cafe_id", folder).not("image_url", "is", null).order("id").range(from, to) as unknown as PromiseLike<{ data: { id: string; image_url: string | null }[] | null; error: unknown }>,
        50_000,
        "photo sweep"
      ),
      fetchAll<{ id: string; image_url: string | null }>(
        (from, to) => db.from("menu_categories").select("id, image_url").eq("cafe_id", folder).not("image_url", "is", null).order("id").range(from, to) as unknown as PromiseLike<{ data: { id: string; image_url: string | null }[] | null; error: unknown }>,
        50_000,
        "photo sweep"
      ),
    ]);
    if (items.truncated || cats.truncated) return;
    for (const r of [...items.rows, ...cats.rows]) {
      const p = photoPath(r.image_url);
      if (p) used.add(p);
    }

    const remove = unusedPhotos(listed.data, folder, used);
    if (remove.length) {
      const { error } = await db.storage.from(PHOTO_BUCKET).remove(remove);
      if (error) console.error("[admin] photo cleanup failed:", error.message);
    }
  } catch (err) {
    console.error("[admin] photo cleanup skipped:", err instanceof Error ? err.message : err);
  }
}

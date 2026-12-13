import { after } from "next/server";
import sharp from "sharp";
import { z } from "zod";
import { PHOTO_BUCKET } from "@/lib/admin/photoUrl";
import { slugify } from "@/lib/admin/types";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { AdminError, fromDbError } from "@/lib/server/errors";
import { shouldSweep, sweepPhotos } from "@/lib/server/photoSweep";

const MAX_BYTES = 2 * 1024 * 1024;

const Input = z.strictObject({
  name: z.string().max(200),
  data: z.string().min(16).max(Math.ceil((MAX_BYTES * 4) / 3) + 8).regex(/^[A-Za-z0-9+/]+=*$/),
  maxSize: z.number().int().min(200).max(1600).default(1200),
});

/**
 * Dish / category photo upload (managers and owners; the storage policy checks again).
 * The file is decoded here, so only real JPG / PNG / WebP images get through; it is
 * re-encoded to WebP (which drops hidden data such as GPS location and camera details),
 * capped in size, and stored in this cafe's own folder under a new name. Afterwards,
 * now and then, photos nothing uses any more are removed (photoSweep.ts).
 */
export const POST = adminPost({ role: "manager", input: Input, maxBody: 3_000_000, limit: { windowS: 600, max: 40 } }, async ({ db, input }) => {
  const bytes = Buffer.from(input.data, "base64");
  if (bytes.length === 0 || bytes.length > MAX_BYTES) throw new AdminError(413, "That photo is too large. Try a smaller one.", "TOO_LARGE");
  let out: Buffer;
  try {
    const image = sharp(bytes, { limitInputPixels: 40_000_000, failOn: "error" });
    const meta = await image.metadata();
    if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format)) throw new Error("format");
    out = await image
      .rotate() // apply the camera orientation, then drop the metadata
      .resize({ width: input.maxSize, height: input.maxSize, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    throw new AdminError(400, "That file isn't a photo we can use. Use a JPG, PNG or WebP photo.", "BAD_IMAGE");
  }
  const path = `${cafeId()}/${slugify(input.name, 50) || "photo"}-${Date.now()}.webp`;
  const { error } = await db.storage.from(PHOTO_BUCKET).upload(path, out, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
  if (error) throw fromDbError({ message: error.message, code: /row-level|policy|unauthor/i.test(error.message) ? "42501" : "" }, "photo upload");
  if (shouldSweep()) after(() => sweepPhotos(db));
  return { url: db.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl };
});

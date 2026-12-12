"use client";

import { apiPost } from "@/lib/api";

export { PHOTO_BUCKET, PHOTO_URL, photoSrc } from "./photoUrl";

/** Returns an error message, or null when the file can be uploaded. */
export function checkPhotoFile(file: File): string | null {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return "Use a JPG, PNG or WebP photo.";
  if (file.size > 10 * 1024 * 1024) return "That photo is over 10 MB.";
  return null;
}

/** Shrinks a photo to ≤maxSize px WebP in the browser before upload (keeps uploads small and the storefront fast). */
async function toWebp(file: File, maxSize: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not process the image."))), "image/webp", 0.85));
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(new Error("Could not read the image."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Resizes a photo in the browser, then sends it to the portal's server, which checks it,
 * re-encodes it (stripping hidden data such as GPS location) and stores it in this cafe's
 * folder. Returns its public URL. Throws on failure.
 */
export async function uploadPhoto(name: string, file: File, maxSize = 1200): Promise<string> {
  const problem = checkPhotoFile(file);
  if (problem) throw new Error(problem);
  const blob = await toWebp(file, maxSize);
  if (blob.size > 2 * 1024 * 1024) throw new Error("That photo is still over 2 MB after resizing. Try a smaller one.");
  const { url } = await apiPost<{ url: string }>("photos", { name, data: await toBase64(blob), maxSize });
  return url;
}

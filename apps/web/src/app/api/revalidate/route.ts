import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { REVALIDATE_HEADER, verifyRevalidation } from "@shared/lib/server/revalidateSignature";
import { readJsonObject } from "@shared/lib/server/security";

/**
 * Called by the admin portal's SERVER (apps/admin) after it edits the menu, offers or
 * timings, so this site's cached data refreshes on the next visit. Not callable from a
 * browser: every request must carry a valid signature made with REVALIDATE_SECRET
 * (lib/server/revalidateSignature.ts). Anything else gets the same 404.
 */
export async function POST(req: NextRequest) {
  const read = await readJsonObject(req, 500);
  const tags = "body" in read ? verifyRevalidation(req.headers.get(REVALIDATE_HEADER), read.body.tags) : null;
  if (!tags) return NextResponse.json({ error: "Not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  // expire: 0 → the very next visit fetches fresh data (e.g. a dish just marked sold out)
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
  return NextResponse.json({ revalidated: tags }, { headers: { "Cache-Control": "no-store" } });
}

import { NextResponse, type NextRequest } from "next/server";
import { opsAlert } from "@shared/lib/server/notify";
import { isCrossSite, readJsonObject, text } from "@shared/lib/server/security";

/**
 * Crash reports from the portal's error boundaries (@shared/lib/reportError.ts). Logged
 * as structured JSON and alerted (the alert webhook is throttled per event).
 * Only same-site requests, small bodies, and plain text are accepted.
 */
export async function POST(req: NextRequest) {
  if (isCrossSite(req)) return new NextResponse(null, { status: 403 });
  const read = await readJsonObject(req, 4_000);
  if ("status" in read) return new NextResponse(null, { status: read.status });
  const b = read.body;
  await opsAlert("client_error", {
    source: text(b.source, 40),
    message: text(b.message, 500),
    digest: text(b.digest, 40),
    path: text(b.path, 200),
    stack: text(b.stack, 1500),
    userAgent: req.headers.get("user-agent")?.slice(0, 200),
  });
  return new NextResponse(null, { status: 204 });
}

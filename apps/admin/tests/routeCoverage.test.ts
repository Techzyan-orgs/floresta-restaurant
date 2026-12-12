import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Every portal API route must be built with adminGet / adminPost (lib/server/adminRoute.ts),
 * which applies the same-site, session, lock, role, rate-limit and input checks. A route
 * written any other way fails this test, and so the build.
 */
const API = fileURLToPath(new URL("../src/app/api", import.meta.url));

function routes(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? routes(p) : name === "route.ts" ? [p] : [];
  });
}

const files = routes(API);

describe("portal API routes", () => {
  it("exist", () => {
    expect(files.length).toBeGreaterThan(30);
  });

  it.each(files.map((f) => [relative(API, f).replace(/\\/g, "/"), f]))("%s goes through adminRoute", (_name, file) => {
    const src = readFileSync(file, "utf8");
    const handlers = [...src.matchAll(/export\s+(?:const|async function|function)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b([^\n]*)/g)];
    expect(handlers.length).toBeGreaterThan(0);
    for (const [, method, rest] of handlers) {
      if (file.replace(/\\/g, "/").endsWith("/api/client-errors/route.ts")) continue; // crash reports: no session by design
      expect(method === "GET" ? /=\s*adminGet\(/.test(rest) : /=\s*adminPost\(/.test(rest), `${method} must be adminGet/adminPost`).toBe(true);
    }
    // No route may use the service-role key or create its own unchecked Supabase client
    expect(src).not.toMatch(/SERVICE_ROLE|service_role|createClient\(/);
  });
});

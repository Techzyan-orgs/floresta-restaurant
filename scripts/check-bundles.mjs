#!/usr/bin/env node
/**
 * After `npm run build`: proves that no browser bundle can talk to Supabase Auth or the
 * database. The admin portal's browser code may only contain the live-alert listener
 * (Supabase Realtime, public key); the public site's none at all. Exit code 1 on failure.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const rules = [
  {
    app: "apps/admin/.next/static",
    forbidden: ["grant_type=refresh_token", "signInWithPassword", "/rest/v1", "x-supabase-api-version", "service_role", "functions/v1"],
  },
  {
    app: "apps/web/.next/static",
    forbidden: ["grant_type=refresh_token", "signInWithPassword", "/rest/v1", "x-supabase-api-version", "service_role", "realtime/v1"],
  },
];

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".js") ? [p] : [];
  });
}

let failed = false;
for (const { app, forbidden } of rules) {
  let list;
  try {
    list = files(app);
  } catch {
    console.error(`[bundles] ${app} not found: run the build first`);
    process.exit(1);
  }
  for (const file of list) {
    const src = readFileSync(file, "utf8");
    for (const marker of forbidden) {
      if (src.includes(marker)) {
        console.error(`[bundles] ${file} contains "${marker}"`);
        failed = true;
      }
    }
  }
  console.log(`[bundles] ${app}: ${list.length} files checked`);
}
if (failed) {
  console.error("[bundles] FAILED: browser code must not reach Supabase Auth or the database");
  process.exit(1);
}
console.log("[bundles] OK");

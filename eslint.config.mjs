import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Two Next.js apps in one repository
    settings: { next: { rootDir: ["apps/web/", "apps/admin/"] } },
  },
  {
    // Admin portal: the browser never holds a Supabase sign-in token. Only server code
    // (src/lib/server, API routes) may use the Supabase client; browser code talks to
    // the portal's own /api/admin routes (src/lib/api.ts).
    files: ["apps/admin/src/**/*.{ts,tsx}"],
    ignores: ["apps/admin/src/lib/server/**", "apps/admin/src/app/api/**", "apps/admin/src/proxy.ts", "apps/admin/src/instrumentation.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "@supabase/supabase-js", message: "Browser code must not use Supabase directly. Call the portal's API (src/lib/api.ts)." },
            { name: "@supabase/ssr", message: "Sessions are kept by the portal's server (src/lib/server/session.ts)." },
            { name: "postgres", message: "Database access belongs in server code (src/lib/server)." },
          ],
          patterns: [{ group: ["@/lib/server/*", "@shared/lib/server/*"], message: "Server-only module: import it from server code (API routes, src/lib/server)." }],
        },
      ],
    },
  },
  {
    // The live-alert listener is the only browser code that may talk to Supabase Realtime (public key, secret topic)
    files: ["apps/admin/src/**/*.{ts,tsx}"],
    ignores: ["apps/admin/src/components/admin/AdminProvider.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: "ImportDeclaration[source.value='@supabase/realtime-js']", message: "Only AdminProvider listens to live alerts." },
      ],
    },
  },
  {
    // The public site has no admin portal and never talks to Supabase from the browser
    files: ["apps/web/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { paths: [{ name: "@supabase/supabase-js", message: "The public site doesn't use Supabase Auth or the Data API." }] }],
    },
  },
  globalIgnores(["**/.next/**", "**/out/**", "**/build/**", "**/next-env.d.ts", "node_modules/**"]),
]);

export default eslintConfig;

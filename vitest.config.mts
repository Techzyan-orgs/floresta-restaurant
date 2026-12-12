import { defineConfig } from "vitest/config";

// One test run for the whole repository; each package keeps its own aliases.
export default defineConfig({
  test: {
    projects: ["packages/shared/vitest.config.mts", "apps/web/vitest.config.mts", "apps/admin/vitest.config.mts"],
  },
});

import type { Instrumentation } from "next";

/**
 * Runs once when a portal server instance starts: checks the configuration and logs
 * every problem (lib/server/env.ts), so a half-configured deployment is visible in the
 * host's logs immediately.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { checkEnvironment } = await import("@/lib/server/env");
  const problems = checkEnvironment();
  for (const p of problems) {
    (p.level === "error" ? console.error : console.warn)(`[config] ${p.level.toUpperCase()}: ${p.message}`);
  }
  const errors = problems.filter((p) => p.level === "error");
  if (errors.length && process.env.NODE_ENV === "production") {
    const { opsAlert } = await import("@shared/lib/opsAlert");
    await opsAlert("admin_configuration_incomplete", { problems: errors.map((p) => p.message) });
  }
}

/** Every unhandled server error (pages, route handlers, proxy) → structured log + alert. Never includes request bodies. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { opsAlert } = await import("@shared/lib/opsAlert");
  await opsAlert("admin_server_error", {
    message: err instanceof Error ? err.message : String(err),
    digest: typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : undefined,
    method: request.method,
    path: request.path.split("?")[0],
    routePath: context.routePath,
    routeType: context.routeType,
  });
};

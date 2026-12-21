/**
 * Centralized error reporting. Always logs to the console.
 * All error boundaries and Server Actions should route errors through this
 * function so there's a single place to swap providers.
 *
 * @example
 * import { reportError } from "~/lib/error-reporter";
 *
 * try {
 *   // ...
 * } catch (error) {
 *   reportError(error, { route: "/dashboard", phase: "data-fetch" });
 * }
 */
export function reportError(
  error: unknown,
  context?: Record<string, unknown>
): void {
  const payload = {
    timestamp: new Date().toISOString(),
    level: "error",
    message: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
    ...context,
  };

  // This module also runs in the browser, where only the inlined `process.env.NODE_ENV` exists.
  // biome-ignore lint/style/noProcessEnv: client-safe; validated server env cannot be imported here.
  if (process.env.NODE_ENV === "development") {
    console.error("[ErrorReporter]", payload.message, payload);
  } else {
    // Structured JSON for log aggregators (Vercel, Cloudflare, etc.)
    console.error(JSON.stringify(payload));
  }
}

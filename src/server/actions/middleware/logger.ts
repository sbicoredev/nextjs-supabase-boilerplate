import { createMiddleware } from "next-safe-action";

/**
 * Logs one structured line per Server Action: name, duration and whether it
 * produced a server error. Inputs and results are deliberately NOT logged,
 * since they contain passwords, OTP codes and email addresses.
 */
export const loggerMiddleware = createMiddleware().define(
  async ({ next, metadata }) => {
    const start = Date.now();
    const result = await next();
    console.info(
      JSON.stringify({
        level: "info",
        scope: "action",
        action: metadata?.actionName,
        durationMs: Date.now() - start,
        ok: result.success,
      })
    );
    return result;
  }
);

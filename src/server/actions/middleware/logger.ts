import { createMiddleware } from "next-safe-action";

/**
 * Logs one structured line per Server Action: name, duration and whether it
 * completed. A `redirect()` counts as completed: next-safe-action reports it as
 * unsuccessful because it is a thrown navigation. Inputs and results are
 * deliberately NOT logged, since they contain passwords, OTP codes and email
 * addresses.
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
        ok: result.success || result.navigationKind === "redirect",
      })
    );
    return result;
  }
);

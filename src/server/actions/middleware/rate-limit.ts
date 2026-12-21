import { createMiddleware } from "next-safe-action";

import { getIP } from "~/server/get-ip";
import { rateLimitOrThrow } from "~/server/rate-limit/enforce";

/** Limits a Server Action per client IP, under the given policy. */
export const ipRateLimitMiddleware = (policy: "page" | "auth") =>
  createMiddleware().define(async ({ next }) => {
    await rateLimitOrThrow(policy, await getIP());
    return await next();
  });

/** Limits a signed-in user per action. Needs `ctx.user` and `metadata.actionName`. */
export const userActionRateLimit = (userId: string, actionName: string) =>
  rateLimitOrThrow("userAction", `${userId}:${actionName}`);

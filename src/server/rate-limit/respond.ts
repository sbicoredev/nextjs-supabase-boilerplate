import "server-only";

import type { Ratelimit } from "@upstash/ratelimit";

import { checkRateLimit } from "./check";

/**
 * Rate-limit a plain HTTP request (proxy, route handlers). Returns the response
 * to send instead of handling the request, or null when it may go ahead.
 * Server Actions throw an ActionError instead (see actions/middleware).
 */
export async function rateLimitResponse(
  limiter: Ratelimit,
  identifier: string
): Promise<Response | null> {
  const outcome = await checkRateLimit(limiter, identifier);
  if (outcome.ok) {
    return null;
  }
  if (outcome.reason === "backend_unavailable") {
    // Fail closed; see ./check.ts.
    return new Response("Service Unavailable", { status: 503 });
  }
  const { limit, remaining, reset } = outcome.result;
  return new Response("Too Many Requests, Please try again later.", {
    status: 429,
    headers: {
      "X-RateLimit-Limit": limit.toString(),
      "X-RateLimit-Remaining": remaining.toString(),
      "X-RateLimit-Reset": reset.toString(),
      "Retry-After": Math.max(
        1,
        Math.ceil((reset - Date.now()) / 1000)
      ).toString(),
    },
  });
}

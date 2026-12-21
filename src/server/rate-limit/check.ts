import "server-only";

import type { Ratelimit } from "@upstash/ratelimit";

import { reportError } from "~/lib/error-reporter";

type RatelimitResponse = {
  /** Whether the request may pass(true) or exceeded the limit(false) */
  success: boolean;
  /** Maximum number of requests allowed within a window. */
  limit: number;
  /** How many requests the user has left within the current window. */
  remaining: number;
  /** Unix timestamp in milliseconds when the limits are reset. */
  reset: number;
};

/**
 * Single, documented fail-mode for every rate-limited surface in the app
 * (public middleware in `proxy.ts` and the Server Action rate-limit
 * middleware). Previously these disagreed: `proxy.ts` failed closed (503)
 * if the Redis/Upstash call threw, but the action middleware had no
 * try/catch at all and would surface a raw, unhandled error instead.
 *
 * Default policy: fail CLOSED. Credential stuffing and OTP guessing during a
 * rate-limit outage are worse than a brief 429/503. Callers whose abuse risk is
 * low (plain page loads in `proxy.ts`) pass `{ failMode: "open" }`, so a Redis
 * outage does not take the whole site down. `FAIL_MODE` is the default.
 */
export const FAIL_MODE: "open" | "closed" = "closed";

export type RateLimitOutcome =
  | { ok: true; result: RatelimitResponse }
  | { ok: false; reason: "rate_limited"; result: RatelimitResponse }
  | { ok: false; reason: "backend_unavailable" };

export async function checkRateLimit(
  limiter: Ratelimit,
  identifier: string,
  { failMode = FAIL_MODE }: { failMode?: "open" | "closed" } = {}
): Promise<RateLimitOutcome> {
  try {
    const result = await limiter.limit(identifier);
    // When Redis has not answered within its timeout (5 s by default),
    // @upstash/ratelimit resolves `success: true` instead of throwing. Treat
    // that as the outage it is, or a slow backend would switch limiting off.
    if (result.reason === "timeout") {
      throw new Error("Rate limit backend timed out");
    }
    if (!result.success) {
      return { ok: false, reason: "rate_limited", result };
    }
    return { ok: true, result };
  } catch (error) {
    // The identifier is deliberately not logged: it can be an email address.
    reportError(error, { scope: "rate-limit" });
    if (failMode === "open") {
      return {
        ok: true,
        result: { success: true, limit: 0, remaining: 0, reset: 0 },
      };
    }
    return { ok: false, reason: "backend_unavailable" };
  }
}

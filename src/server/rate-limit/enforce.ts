import "server-only";

import { ErrorMessage } from "~/constants/error-message";
import { serverEnv } from "~/env/server";
import { ActionError } from "~/server/actions/action-error";

import type { RateLimitOutcome } from "./check";
import { checkRateLimit } from "./check";
import type { PolicyName } from "./policies";
import { failModeOf, getLimiter } from "./policies";

/**
 * The one way to rate limit anything. Pick a policy from `./policies`, give it
 * a key. They all honour RATE_LIMIT_ENABLED and the policy's fail mode, so no
 * caller repeats those decisions.
 *
 *   await rateLimitOrThrow("auth", ip)          // Server Actions
 *   const blocked = await rateLimitResponse("api", `ip:${ip}`)   // routes, proxy
 */
export type Verdict = { ok: true } | Extract<RateLimitOutcome, { ok: false }>;

export async function rateLimit(
  policy: PolicyName,
  key: string
): Promise<Verdict> {
  if (!serverEnv.RATE_LIMIT_ENABLED) {
    return { ok: true };
  }
  const outcome = await checkRateLimit(getLimiter(policy), key, {
    failMode: failModeOf(policy),
  });
  return outcome.ok ? { ok: true } : outcome;
}

/** For Server Actions: a refusal becomes an ActionError the UI can show. */
export async function rateLimitOrThrow(policy: PolicyName, key: string) {
  const verdict = await rateLimit(policy, key);
  if (!verdict.ok) {
    throw new ActionError(ErrorMessage.rateLimit.tooManyRequest);
  }
}

/** For plain HTTP: the response to send instead, or null when it may proceed. */
export async function rateLimitResponse(
  policy: PolicyName,
  key: string
): Promise<Response | null> {
  const verdict = await rateLimit(policy, key);
  if (verdict.ok) {
    return null;
  }
  if (verdict.reason === "backend_unavailable") {
    return new Response("Service Unavailable", { status: 503 });
  }
  const { limit, remaining, reset } = verdict.result;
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

/** Forgets what a key has used (e.g. after a correct one-time code). */
export async function resetRateLimit(policies: PolicyName[], key: string) {
  if (!serverEnv.RATE_LIMIT_ENABLED) {
    return;
  }
  await Promise.allSettled(
    policies.map((policy) => getLimiter(policy).resetUsedTokens(key))
  );
}

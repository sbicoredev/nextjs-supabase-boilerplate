import "server-only";

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

import { serverEnv } from "~/env/server";

/**
 * Every rate limit in the app, in one table. To add one: add a row here and
 * call `rateLimit*(name, key)` from `./enforce`. Nothing else builds limiters.
 *
 * `limit` and `window` are functions on purpose: `next build` runs with
 * SKIP_ENV_VALIDATION=1, where t3-env applies no schema defaults, so reading
 * RATE_LIMIT_* while a module loads would hand `slidingWindow` an `undefined`
 * window and crash page-data collection. Limiters are built on first use.
 */
export type FailMode = "open" | "closed";

type Policy = {
  /** What the key is, for the reader; the caller builds the actual key. */
  key: string;
  limit: () => number;
  window: () => `${number} ${"s" | "m" | "h" | "d"}`;
  /**
   * What to do when Redis is unreachable. "open" lets the request through (low
   * abuse risk: plain page loads); "closed" refuses it (credential stuffing,
   * OTP guessing, paid-for work). Default "closed".
   */
  failMode?: FailMode;
  analytics?: boolean;
};

const seconds = (value: number) => `${value} s` as const;

export const POLICIES = {
  /** Page loads. Fails open: an Upstash outage must not take the site down. */
  page: {
    key: "client IP",
    limit: () => serverEnv.RATE_LIMIT_MAX,
    window: () => seconds(serverEnv.RATE_LIMIT_TTL),
    failMode: "open",
    analytics: true,
  },
  /**
   * Router prefetches and Server Action calls: counted, with more headroom
   * than page loads (request-kind.ts explains why they are not exempt).
   */
  background: {
    key: "client IP",
    limit: () => serverEnv.BACKGROUND_RATE_LIMIT_MAX,
    window: () => seconds(serverEnv.RATE_LIMIT_TTL),
    failMode: "open",
  },
  /** Route handlers outside the proxy: used with `ip:` and, once signed in, `user:` keys. */
  api: {
    key: "ip:<ip> or user:<id>",
    limit: () => serverEnv.API_RATE_LIMIT_MAX,
    window: () => seconds(serverEnv.RATE_LIMIT_TTL),
  },
  /** Sign-in, sign-up and other auth actions: strict, per IP. */
  auth: {
    key: "client IP",
    limit: () => serverEnv.AUTH_RATE_LIMIT_MAX,
    window: () => seconds(serverEnv.AUTH_RATE_LIMIT_TTL),
    analytics: true,
  },
  /** Signed-in Server Action calls. */
  userAction: {
    key: "<userId>:<actionName>",
    limit: () => serverEnv.USER_ACTION_RATE_LIMIT_MAX,
    window: () => seconds(serverEnv.RATE_LIMIT_TTL),
  },
  /**
   * One-time code checks, per email address (see otp.ts). A 6 digit code has a
   * million values, so besides this burst limit there is a daily cap.
   */
  otp: { key: "email", limit: () => 5, window: () => "300 s" },
  otpDaily: { key: "email", limit: () => 20, window: () => "1 d" },
  /**
   * Password guesses made from inside a session (change password, delete
   * account). Supabase limits sign-ins per IP only.
   */
  password: { key: "user id", limit: () => 5, window: () => "900 s" },
} as const satisfies Record<string, Policy>;

export type PolicyName = keyof typeof POLICIES;

let redis: Redis | undefined;
const limiters = new Map<PolicyName, Ratelimit>();

function getRedis(): Redis {
  // The validated env, not Redis.fromEnv(): one place reads configuration.
  redis ??= new Redis({
    url: serverEnv.UPSTASH_REDIS_REST_URL ?? "",
    token: serverEnv.UPSTASH_REDIS_REST_TOKEN ?? "",
  });
  return redis;
}

export function getLimiter(name: PolicyName): Ratelimit {
  let limiter = limiters.get(name);
  if (!limiter) {
    const policy: Policy = POLICIES[name];
    limiter = new Ratelimit({
      redis: getRedis(),
      limiter: Ratelimit.slidingWindow(policy.limit(), policy.window()),
      analytics: policy.analytics ?? false,
      prefix: `@ratelimit/${name}`,
    });
    limiters.set(name, limiter);
  }
  return limiter;
}

export function failModeOf(name: PolicyName): FailMode {
  const policy: Policy = POLICIES[name];
  return policy.failMode ?? "closed";
}

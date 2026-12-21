import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Runs the real policies, `enforce` API and `@upstash/ratelimit` Lua scripts
 * against a real Redis, through the Upstash REST protocol. Locally that is the
 * compose service (`pnpm docker:up`):
 *
 *   TEST_UPSTASH_REST_URL=http://localhost:8079 TEST_UPSTASH_REST_TOKEN=example_token pnpm test
 *
 * Skipped when the variables are not set. The unit tests mock the limiter, so
 * this is the only place the sliding window, resets and fail modes meet Redis.
 */
const url = process.env.TEST_UPSTASH_REST_URL;
const token = process.env.TEST_UPSTASH_REST_TOKEN;

const limits = {
  RATE_LIMIT_ENABLED: true,
  RATE_LIMIT_MAX: 5,
  RATE_LIMIT_TTL: 60,
  BACKGROUND_RATE_LIMIT_MAX: 7,
  API_RATE_LIMIT_MAX: 3,
  AUTH_RATE_LIMIT_MAX: 3,
  AUTH_RATE_LIMIT_TTL: 60,
  USER_ACTION_RATE_LIMIT_MAX: 2,
};

vi.mock("~/env/server", () => ({
  serverEnv: {
    ...limits,
    UPSTASH_REDIS_REST_URL: process.env.TEST_UPSTASH_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.TEST_UPSTASH_REST_TOKEN,
  },
}));
vi.mock("~/lib/error-reporter", () => ({ reportError: vi.fn() }));

const fresh = () => randomUUID();
const TOO_MANY = /too many/iu;

/** Runs `fn` n times strictly one after another: a rate window is order-sensitive. */
async function times<T>(
  count: number,
  fn: (index: number) => Promise<T>
): Promise<T[]> {
  const results: T[] = [];
  for (let index = 0; index < count; index += 1) {
    // biome-ignore lint/performance/noAwaitInLoops: the requests must be sequential for the count to mean anything.
    results.push(await fn(index));
  }
  return results;
}

describe.skipIf(!(url && token))("rate limiting against Redis", () => {
  let enforce: typeof import("./enforce");
  let otp: typeof import("./otp");

  beforeAll(async () => {
    enforce = await import("./enforce");
    otp = await import("./otp");
  });

  it("allows exactly the configured number per window, per key", async () => {
    const ip = fresh();
    await times(limits.AUTH_RATE_LIMIT_MAX, () =>
      enforce.rateLimitOrThrow("auth", ip)
    );
    await expect(enforce.rateLimitOrThrow("auth", ip)).rejects.toThrow(
      TOO_MANY
    );
    // Another client is unaffected.
    await expect(
      enforce.rateLimitOrThrow("auth", fresh())
    ).resolves.toBeUndefined();
  });

  it("answers 429 with working headers once the limit is used up", async () => {
    const key = `ip:${fresh()}`;
    const allowed = await times(limits.API_RATE_LIMIT_MAX, () =>
      enforce.rateLimitResponse("api", key)
    );
    expect(allowed.every((response) => response === null)).toBe(true);
    const blocked = await enforce.rateLimitResponse("api", key);
    expect(blocked?.status).toBe(429);
    expect(blocked?.headers.get("X-RateLimit-Limit")).toBe(
      String(limits.API_RATE_LIMIT_MAX)
    );
    expect(blocked?.headers.get("X-RateLimit-Remaining")).toBe("0");
    const retryAfter = Number(blocked?.headers.get("Retry-After"));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(limits.AUTH_RATE_LIMIT_TTL);
  });

  it("keeps policies separate: using up `api` leaves `page` for the same key alone", async () => {
    const key = fresh();
    await times(limits.API_RATE_LIMIT_MAX + 1, () =>
      enforce.rateLimit("api", key)
    );
    expect((await enforce.rateLimit("api", key)).ok).toBe(false);
    expect((await enforce.rateLimit("page", key)).ok).toBe(true);
  });

  it("limits a user per action, not across actions", async () => {
    const user = fresh();
    await times(limits.USER_ACTION_RATE_LIMIT_MAX, () =>
      enforce.rateLimitOrThrow("userAction", `${user}:updateProfile`)
    );
    await expect(
      enforce.rateLimitOrThrow("userAction", `${user}:updateProfile`)
    ).rejects.toThrow();
    await expect(
      enforce.rateLimitOrThrow("userAction", `${user}:markRead`)
    ).resolves.toBeUndefined();
  });

  it("one-time codes: 5 guesses per address (case and spaces ignored), a correct code resets", async () => {
    const email = `${fresh()}@Example.com`;
    await times(5, (index) =>
      otp.limitOtpAttempts(index % 2 ? `  ${email.toLowerCase()} ` : email)
    );
    await expect(otp.limitOtpAttempts(email.toUpperCase())).rejects.toThrow(
      TOO_MANY
    );
    await otp.clearOtpAttempts(email);
    await expect(otp.limitOtpAttempts(email)).resolves.toBeUndefined();
  });

  it("fails open for page traffic and closed for everything else when Redis is down", async () => {
    vi.resetModules();
    vi.doMock("~/env/server", () => ({
      serverEnv: {
        ...limits,
        UPSTASH_REDIS_REST_URL: "http://127.0.0.1:9", // nothing listens here
        UPSTASH_REDIS_REST_TOKEN: "x",
      },
    }));
    const down = await import("./enforce");
    expect(await down.rateLimitResponse("page", fresh())).toBeNull();
    expect(await down.rateLimitResponse("background", fresh())).toBeNull();
    expect((await down.rateLimitResponse("api", fresh()))?.status).toBe(503);
    await expect(down.rateLimitOrThrow("auth", fresh())).rejects.toThrow();
    vi.doUnmock("~/env/server");
  }, 60_000);
});

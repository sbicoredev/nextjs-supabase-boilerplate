import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  RATE_LIMIT_MAX: 60,
  RATE_LIMIT_TTL: 60,
  BACKGROUND_RATE_LIMIT_MAX: 300,
  API_RATE_LIMIT_MAX: 120,
  AUTH_RATE_LIMIT_MAX: 5,
  AUTH_RATE_LIMIT_TTL: 60,
  USER_ACTION_RATE_LIMIT_MAX: 30,
  UPSTASH_REDIS_REST_URL: "https://redis.example",
  UPSTASH_REDIS_REST_TOKEN: "token",
}));
vi.mock("~/env/server", () => ({ serverEnv: env }));

const created = vi.hoisted(() => [] as { prefix: string; limit: number }[]);
vi.mock("@upstash/redis", () => ({ Redis: class {} }));
vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: Object.assign(
    class {
      constructor(options: { prefix: string; limiter: { limit: number } }) {
        created.push({ prefix: options.prefix, limit: options.limiter.limit });
      }
    },
    { slidingWindow: (limit: number) => ({ limit }) }
  ),
}));

const WINDOW = /^\d+ [smhd]$/u;
const { POLICIES, failModeOf, getLimiter } = await import("./policies");
type Name = keyof typeof POLICIES;
const names = Object.keys(POLICIES) as Name[];

describe("rate limit policies", () => {
  beforeEach(() => {
    created.length = 0;
  });

  it("gives every policy a positive limit and a valid window", () => {
    for (const name of names) {
      expect(POLICIES[name].limit(), name).toBeGreaterThan(0);
      expect(POLICIES[name].window(), name).toMatch(WINDOW);
    }
  });

  it("fails open only for plain page traffic; everything else fails closed", () => {
    const open = names.filter((name) => failModeOf(name) === "open");
    expect(open.sort()).toEqual(["background", "page"]);
  });

  it("builds each limiter once, lazily, under its own prefix", () => {
    expect(created).toHaveLength(0);
    getLimiter("auth");
    getLimiter("auth");
    getLimiter("page");
    expect(created.map((entry) => entry.prefix)).toEqual([
      "@ratelimit/auth",
      "@ratelimit/page",
    ]);
  });

  it("reads limits from the validated env", () => {
    getLimiter("userAction");
    expect(created.at(-1)?.limit).toBe(env.USER_ACTION_RATE_LIMIT_MAX);
  });
});

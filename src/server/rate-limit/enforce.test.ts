import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ RATE_LIMIT_ENABLED: true }));
vi.mock("~/env/server", () => ({ serverEnv: env }));
vi.mock("~/lib/error-reporter", () => ({ reportError: vi.fn() }));

const limit = vi.hoisted(() => vi.fn());
const resetUsedTokens = vi.hoisted(() => vi.fn());
vi.mock("./policies", () => ({
  getLimiter: () => ({ limit, resetUsedTokens }),
  failModeOf: (name: string) =>
    name === "page" || name === "background" ? "open" : "closed",
}));

const { rateLimit, rateLimitOrThrow, rateLimitResponse, resetRateLimit } =
  await import("./enforce");

const TOO_MANY = /too many/iu;
const allowed = { success: true, limit: 5, remaining: 4, reset: Date.now() };
const blocked = {
  success: false,
  limit: 5,
  remaining: 0,
  reset: Date.now() + 30_000,
};

describe("rate limit enforcement", () => {
  beforeEach(() => {
    env.RATE_LIMIT_ENABLED = true;
    limit.mockReset();
    resetUsedTokens.mockReset();
  });

  it("does nothing when rate limiting is disabled", async () => {
    env.RATE_LIMIT_ENABLED = false;
    expect(await rateLimit("auth", "1.2.3.4")).toEqual({ ok: true });
    expect(await rateLimitResponse("auth", "1.2.3.4")).toBeNull();
    await resetRateLimit(["otp"], "a@b.co");
    expect(limit).not.toHaveBeenCalled();
    expect(resetUsedTokens).not.toHaveBeenCalled();
  });

  it("lets a request under the limit through", async () => {
    limit.mockResolvedValue(allowed);
    await expect(rateLimitOrThrow("auth", "ip")).resolves.toBeUndefined();
    expect(await rateLimitResponse("auth", "ip")).toBeNull();
  });

  it("throws an ActionError for actions over the limit", async () => {
    limit.mockResolvedValue(blocked);
    await expect(rateLimitOrThrow("auth", "ip")).rejects.toThrow(TOO_MANY);
  });

  it("answers 429 with the standard headers over the limit", async () => {
    limit.mockResolvedValue(blocked);
    const response = await rateLimitResponse("api", "ip:1");
    expect(response?.status).toBe(429);
    expect(response?.headers.get("X-RateLimit-Remaining")).toBe("0");
    expect(Number(response?.headers.get("Retry-After"))).toBeGreaterThan(0);
  });

  it("fails closed (503) for strict policies when Redis is down", async () => {
    limit.mockRejectedValue(new Error("redis down"));
    expect((await rateLimitResponse("api", "ip:1"))?.status).toBe(503);
    await expect(rateLimitOrThrow("otp", "a@b.co")).rejects.toThrow();
  });

  it("fails open for page traffic when Redis is down", async () => {
    limit.mockRejectedValue(new Error("redis down"));
    expect(await rateLimitResponse("page", "1.2.3.4")).toBeNull();
    expect(await rateLimitResponse("background", "1.2.3.4")).toBeNull();
  });

  it("resets every listed policy for a key", async () => {
    await resetRateLimit(["otp", "otpDaily"], "a@b.co");
    expect(resetUsedTokens).toHaveBeenCalledTimes(2);
    expect(resetUsedTokens).toHaveBeenCalledWith("a@b.co");
  });
});

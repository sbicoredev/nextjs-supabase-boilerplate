import { beforeEach, describe, expect, it, vi } from "vitest";

const reportError = vi.fn();
vi.mock("~/lib/error-reporter", () => ({ reportError }));

const { checkRateLimit, FAIL_MODE } = await import("./check");

type Limiter = Parameters<typeof checkRateLimit>[0];
const limiter = (limit: () => Promise<unknown>) =>
  ({ limit }) as unknown as Limiter;

describe("checkRateLimit", () => {
  beforeEach(() => reportError.mockClear());

  it("allows requests under the limit", async () => {
    const result = { success: true, limit: 5, remaining: 4, reset: 1 };
    const outcome = await checkRateLimit(
      limiter(async () => result),
      "1.2.3.4"
    );
    expect(outcome).toEqual({ ok: true, result });
  });

  it("reports rate_limited with the details", async () => {
    const result = { success: false, limit: 5, remaining: 0, reset: 99 };
    const outcome = await checkRateLimit(
      limiter(async () => result),
      "1.2.3.4"
    );
    expect(outcome).toEqual({ ok: false, reason: "rate_limited", result });
  });

  // The library does not throw when Redis hangs: it answers `success: true`.
  it("treats a library timeout as an outage, not as a pass", async () => {
    const result = {
      success: true,
      limit: 0,
      remaining: 0,
      reset: 0,
      reason: "timeout",
    };
    const outcome = await checkRateLimit(
      limiter(async () => result),
      "1.2.3.4"
    );
    expect(reportError).toHaveBeenCalledOnce();
    expect(outcome.ok).toBe(FAIL_MODE === "open");
  });

  it("applies the single documented fail mode when the backend throws", async () => {
    const outcome = await checkRateLimit(
      limiter(() => Promise.reject(new Error("redis down"))),
      "1.2.3.4"
    );
    expect(reportError).toHaveBeenCalledOnce();
    if (FAIL_MODE === "closed") {
      expect(outcome).toEqual({ ok: false, reason: "backend_unavailable" });
    } else {
      expect(outcome.ok).toBe(true);
    }
  });

  it("lets a caller choose to fail open, and still reports", async () => {
    const outcome = await checkRateLimit(
      limiter(() => Promise.reject(new Error("redis down"))),
      "1.2.3.4",
      { failMode: "open" }
    );
    expect(outcome.ok).toBe(true);
    expect(reportError).toHaveBeenCalledOnce();
  });

  it("never puts the identifier (an email, for OTP checks) in the log", async () => {
    await checkRateLimit(
      limiter(() => Promise.reject(new Error("redis down"))),
      "victim@example.com"
    );
    expect(JSON.stringify(reportError.mock.calls)).not.toContain(
      "victim@example.com"
    );
  });
});

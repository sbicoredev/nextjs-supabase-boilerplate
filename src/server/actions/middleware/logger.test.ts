import { notFound, redirect } from "next/navigation";
import { createSafeActionClient } from "next-safe-action";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import z from "zod";

import { loggerMiddleware } from "./logger";

const client = createSafeActionClient({
  defineMetadataSchema: () => z.object({ actionName: z.string() }),
  handleServerError: () => "failed",
})
  .use(loggerMiddleware)
  .metadata({ actionName: "probeAction" });

const logged = vi.fn();

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(logged);
});

afterEach(() => {
  vi.restoreAllMocks();
  logged.mockReset();
});

const lastOk = () => JSON.parse(logged.mock.lastCall?.[0] as string).ok;

describe("loggerMiddleware", () => {
  it("logs a returning action as ok", async () => {
    await client.action(async () => "done")();
    expect(lastOk()).toBe(true);
  });

  it("logs a redirecting action as ok", async () => {
    const action = client.action(async () => redirect("/dashboard"));
    await expect(action()).rejects.toThrow("NEXT_REDIRECT");
    expect(lastOk()).toBe(true);
  });

  it("logs a server error as not ok", async () => {
    await client.action(() => Promise.reject(new Error("boom")))();
    expect(lastOk()).toBe(false);
  });

  it("logs a not-found navigation as not ok", async () => {
    const action = client.action(async () => notFound());
    await expect(action()).rejects.toThrow();
    expect(lastOk()).toBe(false);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

const rateLimitResponse = vi.hoisted(() => vi.fn());
const getCurrentSession = vi.hoisted(() => vi.fn());
vi.mock("~/server/rate-limit/enforce", () => ({ rateLimitResponse }));
vi.mock("~/server/auth/get-current-session", () => ({ getCurrentSession }));
vi.mock("~/server/get-ip", () => ({ getIP: async () => "9.9.9.9" }));

const { apiRoute } = await import("./api-route");

const request = new Request("https://app.test/api/x");
const session = { user: { id: "u1" }, claims: { sub: "u1" } };

describe("apiRoute", () => {
  beforeEach(() => {
    rateLimitResponse.mockReset().mockResolvedValue(null);
    getCurrentSession.mockReset().mockResolvedValue(session);
  });

  it("limits by IP, then by user, then runs the handler", async () => {
    const handler = vi.fn(async () => new Response("ok"));
    const response = await apiRoute({ auth: "required" }, handler)(request, {});
    expect(response.status).toBe(200);
    expect(rateLimitResponse.mock.calls).toEqual([
      ["api", "ip:9.9.9.9"],
      ["api", "user:u1"],
    ]);
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({ session }));
  });

  it("stops at the IP limit before touching the session", async () => {
    rateLimitResponse.mockResolvedValueOnce(
      new Response("slow down", { status: 429 })
    );
    const handler = vi.fn();
    const response = await apiRoute({ auth: "required" }, handler)(request, {});
    expect(response.status).toBe(429);
    expect(getCurrentSession).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
  });

  it("answers 401 (or a custom response) when a session is required", async () => {
    getCurrentSession.mockResolvedValue(null);
    const handler = vi.fn();
    expect(
      (await apiRoute({ auth: "required" }, handler)(request, {})).status
    ).toBe(401);
    const custom = apiRoute(
      {
        auth: "required",
        unauthenticated: () => new Response(null, { status: 404 }),
      },
      handler
    );
    expect((await custom(request, {})).status).toBe(404);
    expect(handler).not.toHaveBeenCalled();
  });

  it("passes a null session to optional routes, with no user limit", async () => {
    getCurrentSession.mockResolvedValue(null);
    const handler = vi.fn(async () => new Response("anon"));
    await apiRoute({ auth: "optional" }, handler)(request, {});
    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({ session: null })
    );
    expect(rateLimitResponse).toHaveBeenCalledTimes(1);
  });

  it("runs the precheck before any limit or lookup", async () => {
    const handler = vi.fn();
    const route = apiRoute(
      {
        auth: "required",
        precheck: () => new Response("bad", { status: 404 }),
      },
      handler
    );
    expect((await route(request, {})).status).toBe(404);
    expect(rateLimitResponse).not.toHaveBeenCalled();
    expect(getCurrentSession).not.toHaveBeenCalled();
  });

  it("stops at the user limit", async () => {
    rateLimitResponse
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(new Response("slow", { status: 429 }));
    const handler = vi.fn();
    expect(
      (await apiRoute({ auth: "required" }, handler)(request, {})).status
    ).toBe(429);
    expect(handler).not.toHaveBeenCalled();
  });
});

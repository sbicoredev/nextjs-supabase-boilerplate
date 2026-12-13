import { beforeEach, describe, expect, it, vi } from "vitest";

import { createNotification } from "./notification-service";

const asServer = vi.hoisted(() => vi.fn());
vi.mock("~/server/db/client", () => ({ asServer, withRls: vi.fn() }));

const input = (href: string) => ({
  title: "Title",
  body: "Body",
  actions: [{ id: "open", label: "Open", href }],
});

describe("createNotification links", () => {
  beforeEach(() => asServer.mockReset());

  it.each([
    "https://evil.example",
    "//evil.example",
    "/.//evil.example",
    "javascript:alert(1)",
    "dashboard",
  ])("rejects %j before touching the database", async (href) => {
    await expect(createNotification("user-id", input(href))).rejects.toThrow(
      "must link to a path on this site"
    );
    expect(asServer).not.toHaveBeenCalled();
  });

  it("stores a path on this site", async () => {
    await createNotification("user-id", input("/dashboard/settings"));
    expect(asServer).toHaveBeenCalledOnce();
  });
});

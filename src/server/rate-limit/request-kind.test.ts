import { describe, expect, it } from "vitest";

import { classifyRequest } from "./request-kind";

const kind = (init: Record<string, string> = {}) =>
  classifyRequest(new Headers(init));

describe("classifyRequest", () => {
  it("treats an ordinary request as a page", () => {
    expect(kind()).toBe("page");
    expect(kind({ accept: "text/html", "user-agent": "Mozilla/5.0" })).toBe(
      "page"
    );
  });

  it("recognises router prefetches", () => {
    expect(kind({ "next-router-prefetch": "1" })).toBe("background");
    expect(kind({ purpose: "prefetch" })).toBe("background");
    expect(kind({ purpose: "Prefetch" })).toBe("background");
    expect(kind({ "sec-purpose": "prefetch;prerender" })).toBe("background");
  });

  it("recognises Server Action calls", () => {
    expect(kind({ "next-action": "abc123" })).toBe("background");
  });

  it("is never an exemption: the result is always a kind that gets limited", () => {
    // A forged header only moves a request to the higher bucket. The proxy
    // limits both kinds (see proxy.ts), so there is no value that skips it.
    const cases: Record<string, string>[] = [
      {},
      { "next-action": "x" },
      { "next-router-prefetch": "1" },
      { purpose: "prefetch" },
      { purpose: "something-else" },
    ];
    for (const headers of cases) {
      expect(["page", "background"]).toContain(kind(headers));
    }
  });

  it("does not treat unrelated purpose values as prefetches", () => {
    expect(kind({ purpose: "preview" })).toBe("page");
    expect(kind({ "sec-purpose": "navigate" })).toBe("page");
  });
});

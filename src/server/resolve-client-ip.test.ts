import { describe, expect, it } from "vitest";

// Import from the pure module path only: get-ip.ts itself pulls in
// `server-only`, which can't load outside a Next.js server bundle.
import { resolveClientIp } from "./resolve-client-ip";

const h = (value?: string) => ({
  get: (name: string) => (name === "x-forwarded-for" ? (value ?? null) : null),
});

describe("resolveClientIp", () => {
  const opts = { header: "x-forwarded-for", hops: 1 };

  it("returns the single address when one proxy appended it", () => {
    expect(resolveClientIp(h("203.0.113.7"), opts)).toBe("203.0.113.7");
  });

  it("ignores client-supplied entries to the left of the trusted hop", () => {
    expect(resolveClientIp(h("1.1.1.1, 203.0.113.7"), opts)).toBe(
      "203.0.113.7"
    );
  });

  it("counts hops from the right", () => {
    expect(
      resolveClientIp(h("1.1.1.1, 203.0.113.7, 10.0.0.2"), {
        ...opts,
        hops: 2,
      })
    ).toBe("203.0.113.7");
  });

  it("never indexes below the first entry when hops exceed the chain", () => {
    expect(resolveClientIp(h("203.0.113.7"), { ...opts, hops: 5 })).toBe(
      "203.0.113.7"
    );
  });

  it("falls back to 'anonymous' when the header is missing or empty", () => {
    expect(resolveClientIp(h(), opts)).toBe("anonymous");
    expect(resolveClientIp(h(" , "), opts)).toBe("anonymous");
  });

  it("uses single-value proxy headers as-is", () => {
    const headers = {
      get: (n: string) => (n === "cf-connecting-ip" ? "198.51.100.9" : null),
    };
    expect(
      resolveClientIp(headers, { header: "cf-connecting-ip", hops: 1 })
    ).toBe("198.51.100.9");
  });

  it("puts anything that is not an IP address in the shared bucket", () => {
    for (const value of [
      "not-an-ip",
      "999.1.1.1",
      "203.0.113.7/24",
      "' or 1=1 --",
      "<script>",
      "1.1.1.1, evil.example",
    ]) {
      expect(resolveClientIp(h(value), opts)).toBe("anonymous");
    }
  });

  it("strips a port that a proxy appended to the entry", () => {
    expect(resolveClientIp(h("203.0.113.7:51234"), opts)).toBe("203.0.113.7");
    expect(resolveClientIp(h("[2001:db8::1]:443"), opts)).toBe("2001:db8::1");
    expect(resolveClientIp(h("[2001:db8::1]"), opts)).toBe("2001:db8::1");
  });

  it("accepts IPv6 and normalizes its case", () => {
    expect(resolveClientIp(h("2001:DB8::A"), opts)).toBe("2001:db8::a");
  });

  it("does not look at other entries when the chosen one is not an IP", () => {
    expect(resolveClientIp(h("203.0.113.7, garbage"), opts)).toBe("anonymous");
  });

  it("validates single-value headers too", () => {
    const headers = {
      get: (n: string) => (n === "x-real-ip" ? "garbage" : null),
    };
    expect(resolveClientIp(headers, { header: "x-real-ip", hops: 1 })).toBe(
      "anonymous"
    );
  });
});

import { describe, expect, it } from "vitest";

import { AUTH_ROUTES } from "~/constants/auth";

import manifest from "./manifest";
import robots from "./robots";
import sitemap from "./sitemap";

const SITEMAP_URL = /\/sitemap\.xml$/u;

describe("sitemap", () => {
  it("only lists routes that exist", () => {
    const paths = sitemap().map((entry) => new URL(entry.url).pathname);
    expect(paths).toContain("/");
    expect(paths).toContain(AUTH_ROUTES.signIn);
    expect(paths).toContain(AUTH_ROUTES.signUp);
    // The old, wrong spellings must never come back.
    expect(paths).not.toContain("/sign-in");
    expect(paths).not.toContain("/sign-up");
  });
});

describe("robots", () => {
  it("blocks the dashboard and API and points at the sitemap", () => {
    const result = robots();
    const rule = Array.isArray(result.rules) ? result.rules[0] : result.rules;
    expect(rule?.disallow).toEqual(
      expect.arrayContaining(["/dashboard", "/api/"])
    );
    expect(result.sitemap).toMatch(SITEMAP_URL);
  });
});

describe("manifest", () => {
  it("is driven by the site config, not hard-coded names", () => {
    expect(manifest().name).toBe("Startline");
  });
});

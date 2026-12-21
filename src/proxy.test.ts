import { describe, expect, it } from "vitest";

import { config } from "./proxy";

// Next turns each matcher entry into an anchored path regex.
const matcher = new RegExp(`^${config.matcher[0]}$`, "u");

describe("proxy matcher", () => {
  it.each([
    "/",
    "/signin",
    "/dashboard",
    "/dashboard/users",
    "/auth/callback",
    "/iconography",
    "/manifest-guide",
  ])("runs for page route %s", (path) => expect(matcher.test(path)).toBe(true));

  it.each([
    "/api/health",
    "/api/session",
    "/_next/static/chunk.js",
    "/_next/image",
    "/logo.svg",
    "/apple-icon.png",
    "/opengraph-image.png",
    "/favicon.ico",
    "/robots.txt",
    "/sitemap.xml",
    "/manifest.webmanifest",
    "/assets/shadow.png",
    "/.well-known/security.txt",
  ])("skips %s", (path) => expect(matcher.test(path)).toBe(false));
});

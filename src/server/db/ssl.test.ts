import { describe, expect, it } from "vitest";

import { resolveDbConfig } from "./ssl";

describe("resolveDbConfig", () => {
  it("verifies TLS for remote hosts by default", () => {
    const config = resolveDbConfig("postgresql://u:p@db.example.com/postgres", {
      ca: "PEM",
    });
    expect(config.ssl).toEqual({ rejectUnauthorized: true, ca: "PEM" });
  });

  it("does not let sslmode in the URL weaken verification", () => {
    const config = resolveDbConfig(
      "postgresql://u:p@db.example.com/postgres?sslmode=no-verify",
      {}
    );
    expect(config.connectionString).not.toContain("sslmode");
    expect(config.ssl).toEqual({ rejectUnauthorized: true });
  });

  it("skips TLS for local development", () => {
    const config = resolveDbConfig("postgresql://u:p@127.0.0.1/postgres", {});
    expect(config.ssl).toBe(false);
  });

  it("accepts a CA written with escaped newlines, as env files require", () => {
    const config = resolveDbConfig("postgresql://u:p@db.example.com/postgres", {
      ca: "-----BEGIN-----\\nabc\\n-----END-----",
    });
    expect(config.ssl).toEqual({
      rejectUnauthorized: true,
      ca: "-----BEGIN-----\nabc\n-----END-----",
    });
  });
});

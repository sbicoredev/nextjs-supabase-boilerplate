import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../../..");
const SESSION_MAX_AGE_DAYS =
  /session_max_age\(\)[\s\S]*?interval '(\d+) days'/u;

/** config.jsonc has comments; strip them (not inside strings) and parse. */
function readConfig() {
  const text = readFileSync(path.join(root, "supabase/config.jsonc"), "utf8");
  const stripped = text.replace(
    /("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//gu,
    (_match, string) => string ?? ""
  );
  return JSON.parse(stripped.replaceAll(/,(\s*[}\]])/gu, "$1"));
}

describe("supabase/config.jsonc", () => {
  const config = readConfig();

  it("never exposes the app or private schemas through the Data API", () => {
    expect(config.api.schemas).not.toContain("app");
    expect(config.api.schemas).not.toContain("private");
  });

  it("requires codes and the current password for sensitive changes", () => {
    expect(config.auth.email.otp_length).toBe(6);
    expect(config.auth.email.double_confirm_changes).toBe(true);
    expect(config.auth.email.secure_password_change).toBe(true);
    expect(config.auth.email.require_current_password).toBe(true);
  });

  it("uses the same session lifetime as the database limit", () => {
    const migrations = readFileSync(
      path.join(root, "supabase/migrations/20261212090000_session_expiry.sql"),
      "utf8"
    );
    const days = Number(SESSION_MAX_AGE_DAYS.exec(migrations)?.[1]);
    expect(days).toBeGreaterThan(0);
    expect(config.auth.sessions.timebox).toBe(`${days * 24}h`);
  });
});

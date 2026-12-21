import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  AVATAR_MAX_BYTES,
  OTP_LENGTH,
  PASSWORD_LENGTH,
} from "~/constants/limits";

const root = path.resolve(import.meta.dirname, "../../..");
const BUCKET_LIMIT = /values \('avatars'[^)]*?, (\d+), array/u;
const BODY_LIMIT = /bodySizeLimit:\s*"(\d+)mb"/u;
const MIB = 1024 * 1024;
const STORAGE_LIMIT_MIB = /^(\d+)MiB$/u;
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

  it("matches the OTP and password rules in the TypeScript validators", () => {
    expect(config.auth.email.otp_length).toBe(OTP_LENGTH);
    expect(config.auth.minimum_password_length).toBe(PASSWORD_LENGTH.min);
  });
});

describe("avatar size limit", () => {
  const read = (file: string) => readFileSync(path.join(root, file), "utf8");

  it("is the same in the Storage bucket as in the app", () => {
    const limit = Number(
      BUCKET_LIMIT.exec(
        read("supabase/migrations/20261212081619_security.sql")
      )?.[1]
    );
    expect(limit).toBe(AVATAR_MAX_BYTES);
  });

  it("fits under the project-wide Storage limit", () => {
    const text = String(readConfig().storage.file_size_limit);
    const mib = Number(STORAGE_LIMIT_MIB.exec(text)?.[1]);
    expect(mib * MIB).toBeGreaterThanOrEqual(AVATAR_MAX_BYTES);
  });

  it("fits in the Server Action body limit, with room for form overhead", () => {
    const mb = Number(BODY_LIMIT.exec(read("next.config.ts"))?.[1]);
    expect(mb * MIB).toBeGreaterThan(AVATAR_MAX_BYTES);
  });
});

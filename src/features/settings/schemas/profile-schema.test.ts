import { describe, expect, it } from "vitest";

import {
  confirmEmailCodeSchema,
  deleteAccountSchema,
  requestEmailChangeSchema,
  updatePasswordSchema,
  updateProfileSchema,
} from "./profile-schema";

describe("updateProfileSchema", () => {
  it("strips fields a user must not set", () => {
    const parsed = updateProfileSchema.parse({
      name: "Ann",
      role: "admin",
      avatarPath: "someone-else/x.png",
    });
    expect(parsed).toEqual({ name: "Ann" });
  });
});

describe("updatePasswordSchema", () => {
  it("requires the new passwords to match", () => {
    const ok = updatePasswordSchema.safeParse({
      currentPassword: "Abcdef12",
      newPassword: "Newpass123",
      confirmPassword: "Newpass123",
    });
    const bad = updatePasswordSchema.safeParse({
      currentPassword: "Abcdef12",
      newPassword: "Newpass123",
      confirmPassword: "Newpass124",
    });
    expect(ok.success).toBe(true);
    expect(bad.success).toBe(false);
  });
});

describe("deleteAccountSchema", () => {
  it("allows a missing password (OAuth-only accounts)", () => {
    expect(deleteAccountSchema.safeParse({}).success).toBe(true);
    expect(deleteAccountSchema.safeParse({ password: "x" }).success).toBe(true);
  });

  it("strips unknown keys", () => {
    const parsed = deleteAccountSchema.parse({ password: "x", token: "abc" });
    expect(parsed).toEqual({ password: "x" });
  });
});

describe("email change schemas", () => {
  it("need a valid email and a 6 digit numeric code", () => {
    expect(
      requestEmailChangeSchema.safeParse({ newEmail: "a@b.co" }).success
    ).toBe(true);
    expect(
      requestEmailChangeSchema.safeParse({ newEmail: "bad" }).success
    ).toBe(false);
    const base = { newEmail: "a@b.co", address: "new" };
    expect(
      confirmEmailCodeSchema.safeParse({ ...base, otp: "123456" }).success
    ).toBe(true);
    expect(
      confirmEmailCodeSchema.safeParse({ ...base, otp: "12345a" }).success
    ).toBe(false);
  });
});

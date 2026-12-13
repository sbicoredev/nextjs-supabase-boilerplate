import { describe, expect, it } from "vitest";

import {
  confirmPasswordSchema,
  emailValidator,
  passwordValidator,
} from "./common";

describe("passwordValidator", () => {
  it.each([
    ["Abcdef12", true],
    ["Str0ngPassword", true],
    ["short1A", false], // < 8
    ["alllowercase1", false], // no uppercase
    ["NoDigitsHere", false], // no number
    [`A1${"x".repeat(29)}`, false], // 31 chars, > 30
  ])("%s -> valid: %s", (value, valid) => {
    expect(passwordValidator.safeParse(value).success).toBe(valid);
  });
});

describe("emailValidator", () => {
  it("accepts a normal address and rejects junk", () => {
    expect(emailValidator.safeParse("a@b.co").success).toBe(true);
    expect(emailValidator.safeParse("not-an-email").success).toBe(false);
  });
});

describe("confirmPasswordSchema", () => {
  it("rejects mismatched passwords on confirmPassword", () => {
    const result = confirmPasswordSchema.safeParse({
      password: "Abcdef12",
      confirmPassword: "Abcdef13",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["confirmPassword"]);
  });
});

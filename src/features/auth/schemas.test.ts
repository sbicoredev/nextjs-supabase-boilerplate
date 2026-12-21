import { describe, expect, it } from "vitest";

import {
  forgotPasswordSchema,
  resetPasswordSchema,
  sendVerificationOtpSchema,
  signInSchema,
  signUpSchema,
  verifyEmailSchema,
} from "./schemas";

describe("auth schemas", () => {
  it("signIn accepts passwords that predate today's strength rules", () => {
    for (const password of ["weak", "a".repeat(64)]) {
      expect(
        signInSchema.safeParse({ email: "a@b.co", password }).success,
        password
      ).toBe(true);
    }
    expect(
      signInSchema.safeParse({ email: "a@b.co", password: "" }).success
    ).toBe(false);
  });

  it("signIn requires a valid email and password", () => {
    expect(
      signInSchema.safeParse({ email: "a@b.co", password: "Abcdef12" }).success
    ).toBe(true);
    expect(
      signInSchema.safeParse({ email: "nope", password: "Abcdef12" }).success
    ).toBe(false);
  });

  it("signUp needs a name of at least 2 characters and matching passwords", () => {
    const base = {
      email: "a@b.co",
      password: "Abcdef12",
      confirmPassword: "Abcdef12",
    };
    expect(signUpSchema.safeParse({ ...base, name: "Ann" }).success).toBe(true);
    expect(signUpSchema.safeParse({ ...base, name: "A" }).success).toBe(false);
    expect(
      signUpSchema.safeParse({
        ...base,
        name: "Ann",
        confirmPassword: "Different1",
      }).success
    ).toBe(false);
  });

  it("verifyEmail wants exactly six digits", () => {
    const parse = (otp: string) =>
      verifyEmailSchema.safeParse({ otp, email: "a@b.co" }).success;
    expect(parse("123456")).toBe(true);
    expect(parse("000000")).toBe(true);
    for (const bad of [
      "123",
      "1234567",
      "12345a",
      "abcdef",
      " 12345",
      "123 456",
      "12345\n",
      "",
    ]) {
      expect(parse(bad), JSON.stringify(bad)).toBe(false);
    }
  });

  it("signUp limits the name to 30 characters, like the profile form", () => {
    const base = {
      email: "a@b.co",
      password: "Abcdef12",
      confirmPassword: "Abcdef12",
    };
    expect(
      signUpSchema.safeParse({ ...base, name: "a".repeat(30) }).success
    ).toBe(true);
    expect(
      signUpSchema.safeParse({ ...base, name: "a".repeat(31) }).success
    ).toBe(false);
  });

  it("reset password wants exactly six digits too", () => {
    const base = {
      email: "a@b.co",
      password: "Abcdef12",
      confirmPassword: "Abcdef12",
    };
    expect(
      resetPasswordSchema.safeParse({ ...base, otp: "12345a" }).success
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({ ...base, otp: "1234567" }).success
    ).toBe(false);
  });

  it("sendVerificationOtp needs a valid email", () => {
    expect(
      sendVerificationOtpSchema.safeParse({ email: "a@b.co" }).success
    ).toBe(true);
    expect(sendVerificationOtpSchema.safeParse({ email: "x" }).success).toBe(
      false
    );
  });

  it("forgot/reset password validate the email", () => {
    expect(forgotPasswordSchema.safeParse({ email: "x" }).success).toBe(false);
    expect(
      resetPasswordSchema.safeParse({
        email: "a@b.co",
        otp: "123456",
        password: "Abcdef12",
        confirmPassword: "Abcdef12",
      }).success
    ).toBe(true);
  });
});

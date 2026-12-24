import z from "zod";

import { NAME_LENGTH, OTP_LENGTH, PASSWORD_LENGTH } from "~/constants/limits";

export const emailValidator = z.email("Enter a valid email address");

export const passwordValidator = z
  .string()
  .min(
    PASSWORD_LENGTH.min,
    `Password must be at least ${PASSWORD_LENGTH.min} characters`
  )
  .max(
    PASSWORD_LENGTH.max,
    `Password must not be greater than ${PASSWORD_LENGTH.max} characters.`
  )
  // Keep in step with Supabase Auth's password_requirements.
  .regex(/[a-z]/u, "Password must include a lowercase letter")
  .regex(/[A-Z]/u, "Password must include an uppercase letter")
  .regex(/[0-9]/u, "Password must include a number");

export const confirmPasswordSchema = z
  .object({
    password: passwordValidator,
    // Only has to match, so a weak password is reported once, on `password`.
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

export const nameValidator = z
  .string()
  .trim()
  .min(NAME_LENGTH.min)
  .max(NAME_LENGTH.max);

const OTP_PATTERN = new RegExp(`^\\d{${OTP_LENGTH}}$`, "u");

/** The one-time code sent by email, e.g. "123456". */
export const otpValidator = z
  .string()
  .regex(OTP_PATTERN, `Enter the ${OTP_LENGTH} digit code`);

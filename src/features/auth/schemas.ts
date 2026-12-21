import { z } from "zod";

import { PASSWORD_INPUT_MAX } from "~/constants/limits";
import {
  confirmPasswordSchema,
  emailValidator,
  nameValidator,
  otpValidator,
} from "~/lib/validators/common";

export const signInSchema = z.object({
  email: emailValidator,
  // Not the strength rules: those apply when a password is chosen. An older
  // or longer password must still be able to sign in.
  password: z.string().min(1, "Enter your password").max(PASSWORD_INPUT_MAX),
});
export type SignInInput = z.infer<typeof signInSchema>;

export const signUpSchema = confirmPasswordSchema.extend({
  name: nameValidator,
  email: emailValidator,
});
export type SignUpInput = z.infer<typeof signUpSchema>;

export const verifyEmailSchema = z.object({
  otp: otpValidator,
  email: emailValidator,
});
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

export const sendVerificationOtpSchema = z.object({
  email: emailValidator,
});
export type SendVerificationOtpInput = z.infer<
  typeof sendVerificationOtpSchema
>;

export const forgotPasswordSchema = z.object({
  email: emailValidator,
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = confirmPasswordSchema.extend({
  otp: otpValidator,
  email: emailValidator,
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

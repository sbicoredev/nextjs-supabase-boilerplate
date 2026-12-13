import { z } from "zod";

import { emailValidator, passwordValidator } from "~/lib/validators/common";

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(30),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const updatePasswordSchema = z
  .object({
    // Not the strength rules: an older password may predate them.
    currentPassword: z.string().min(1, "Enter your current password").max(128),
    newPassword: passwordValidator,
    confirmPassword: passwordValidator,
  })
  .refine(
    ({ newPassword, confirmPassword }) => newPassword === confirmPassword,
    {
      message: "Password not matched",
      path: ["confirmPassword"],
    }
  );
export type UpdatePasswordInput = z.infer<typeof updatePasswordSchema>;

/**
 * `password` is optional on purpose: accounts created through Google/GitHub
 * have none, and then a recent sign-in is required instead. Which rule applies
 * is decided on the server from the account's identities.
 */
export const deleteAccountSchema = z.object({
  password: z.string().max(128).optional(),
});
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;

const otpSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/u, "Enter the 6 digit code");

export const requestEmailChangeSchema = z.object({
  newEmail: emailValidator,
});
export type RequestEmailChangeInput = z.infer<typeof requestEmailChangeSchema>;

/** A code from the current address, or one from the new address. Both are
 * needed before the email changes. */
export const confirmEmailCodeSchema = z.object({
  newEmail: emailValidator,
  otp: otpSchema,
  address: z.enum(["current", "new"]),
});
export type ConfirmEmailCodeInput = z.infer<typeof confirmEmailCodeSchema>;

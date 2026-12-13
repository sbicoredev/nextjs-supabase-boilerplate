import z from "zod";

export const emailValidator = z.email("Enter a valid email address");

export const passwordValidator = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(30, "Password must not be greater than 30 characters.")
  // Keep in step with Supabase Auth's password_requirements.
  .regex(/[a-z]/u, "Password must include a lowercase letter")
  .regex(/[A-Z]/u, "Password must include an uppercase letter")
  .regex(/[0-9]/u, "Password must include a number");

export const confirmPasswordSchema = z
  .object({
    password: passwordValidator,
    confirmPassword: passwordValidator,
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

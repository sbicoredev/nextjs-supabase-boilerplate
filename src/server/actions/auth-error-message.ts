/**
 * Supabase Auth error codes whose meaning is safe to tell the user. Anything
 * else is reported and shown as a generic failure.
 */
const MESSAGES: Record<string, string> = {
  invalid_credentials: "Invalid email or password.",
  email_not_confirmed: "Please verify your email first.",
  user_banned: "This account has been suspended.",
  otp_expired: "That code is invalid or has expired.",
  weak_password:
    "Password is too weak. Use at least 8 characters with letters and numbers.",
  same_password: "The new password must be different from the current one.",
  current_password_invalid: "Your current password is incorrect.",
  current_password_required: "Enter your current password.",
  email_exists: "That email address can't be used.",
  signup_disabled: "Sign-up is currently disabled.",
  over_request_rate_limit: "Too many attempts. Please try again later.",
  over_email_send_rate_limit:
    "Too many emails requested. Please try again later.",
};

export const toAuthMessage = (code: string | undefined) =>
  code ? MESSAGES[code] : undefined;

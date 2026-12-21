export const SIGNUP_EMAIL_COOKIE = "sign-up-email";
export const EMAIL_OTP_COOKIE = "email-otp";
export const CALLBACK_QUERY_NAME = "callback-url";
/** Sent back to the sign-in page as `?error=oauth` when the OAuth return leg fails. */
export const OAUTH_ERROR_PARAM_VALUE = "oauth";

export const AUTH_ROUTES = {
  signIn: "/signin",
  signUp: "/signup",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  verifyEmail: "/verify-email",
} as const;

export const AUTH_REDIRECT_PATHS = {
  afterSignIn: "/dashboard",
  afterSignOut: AUTH_ROUTES.signIn,
  afterSignUp: AUTH_ROUTES.verifyEmail,
  afterEmailVerified: "/dashboard",
  afterRequestResetPass: AUTH_ROUTES.resetPassword,
  afterPassReset: AUTH_ROUTES.signIn,
} as const;

export const OAUTH_PROVIDERS = ["google", "github"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

export const ROLES = ["admin", "user"] as const;

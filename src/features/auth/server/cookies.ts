import "server-only";

import { serverEnv } from "~/env/server";

/**
 * Short-lived cookies that carry the email address between the steps of the
 * sign-up / password-reset flows. They are only ever read on the server
 * (see the verify-email and reset-password pages), so they are httpOnly and
 * invisible to page scripts, and an email address never sits readable in
 * document.cookie.
 */
export const FLOW_COOKIE_MAX_AGE_SECONDS = 24 * 60 * 60;

export const flowCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: serverEnv.NODE_ENV === "production",
  path: "/",
  maxAge: FLOW_COOKIE_MAX_AGE_SECONDS,
} as const;

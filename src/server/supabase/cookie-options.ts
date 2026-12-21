import { serverEnv } from "~/env/server";

/**
 * The app has no browser-side Supabase client, so the session cookies can be
 * httpOnly: page scripts (and therefore XSS) cannot read the tokens.
 */
export const sessionCookieOptions = {
  path: "/",
  sameSite: "lax",
  httpOnly: true,
  secure: serverEnv.NODE_ENV === "production",
} as const;

import "server-only";

import type { OAuthProvider } from "~/constants/auth";
import { serverEnv } from "~/env/server";

type AuthConfig = {
  enableSignUp: boolean;
  readonly enabledOAuthProviders: readonly OAuthProvider[];
};

/**
 * App-side switches. Password rules, OTP length/expiry, email templates, OAuth
 * credentials and rate limits belong to Supabase Auth: supabase/config.jsonc
 * locally, the dashboard when hosted (docs/operations/deployment.md).
 */
export const authConfig: AuthConfig = {
  /** Also turn sign-ups off in Supabase, which is what actually enforces it. */
  enableSignUp: true,
  /** Provider ids the sign-in UI should offer. A getter so it reads at request time. */
  get enabledOAuthProviders() {
    return serverEnv.AUTH_OAUTH_PROVIDERS ?? [];
  },
};

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import {
  AUTH_REDIRECT_PATHS,
  AUTH_ROUTES,
  OAUTH_ERROR_PARAM_VALUE,
} from "~/constants/auth";
import { clientEnv } from "~/env/client";
import { reportError } from "~/lib/error-reporter";
import { recordSessionDevice } from "~/server/auth/record-device";
import { createSessionClient } from "~/server/supabase/clients";
import { getSafeRedirectPath } from "~/utils/safe-redirect";

/** OAuth (PKCE) return leg: trade the one-time code for a session cookie. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  // Built from the configured origin, never from the Host header.
  const to = (path: string) =>
    NextResponse.redirect(new URL(path, clientEnv.NEXT_PUBLIC_APP_URL));

  const failed = () =>
    to(`${AUTH_ROUTES.signIn}?error=${OAUTH_ERROR_PARAM_VALUE}`);

  if (!code || searchParams.has("error")) {
    return failed();
  }
  const supabase = await createSessionClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    reportError(error, { scope: "oauth-callback" });
    return failed();
  }
  await recordSessionDevice(supabase, data.session.access_token);
  return to(
    getSafeRedirectPath(
      searchParams.get("next"),
      AUTH_REDIRECT_PATHS.afterSignIn
    )
  );
}

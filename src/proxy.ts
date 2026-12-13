import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { AUTH_ROUTES, CALLBACK_QUERY_NAME } from "~/constants/auth";
import { serverEnv } from "~/env/server";

import { resolveIp } from "./server/get-ip";
import {
  getBackgroundRateLimit,
  getGeneralRateLimit,
} from "./server/rate-limit/policies";
import { classifyRequest } from "./server/rate-limit/request-kind";
import { rateLimitResponse } from "./server/rate-limit/respond";
import { authKeyFor } from "./server/supabase/auth-key";
import { sessionCookieOptions } from "./server/supabase/cookie-options";

export async function proxy(request: NextRequest) {
  const ip = resolveIp(request.headers);
  if (serverEnv.RATE_LIMIT_ENABLED) {
    // Nothing is exempt: prefetches and Server Action calls are counted in
    // their own, higher bucket (a client can forge the headers that mark them).
    const limiter =
      classifyRequest(request.headers) === "background"
        ? getBackgroundRateLimit()
        : getGeneralRateLimit();
    const blocked = await rateLimitResponse(limiter, ip);
    if (blocked) {
      return blocked;
    }
  }

  // Refresh the session here: Server Components cannot write cookies.
  let response = NextResponse.next({ request });
  const { key, headers } = authKeyFor(ip);
  const supabase = createServerClient(serverEnv.SUPABASE_URL, key, {
    cookieOptions: sessionCookieOptions,
    global: { headers },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, cacheHeaders) => {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        // Stops CDNs caching a response that carries someone's session.
        for (const [header, content] of Object.entries(cacheHeaders ?? {})) {
          response.headers.set(header, content);
        }
      },
    },
  });
  const { data } = await supabase.auth.getClaims();

  // A first, cheap gate only. Pages and actions re-check against the database.
  const { pathname, search } = request.nextUrl;
  const isDashboard =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  if (isDashboard && !data?.claims) {
    const signInUrl = new URL(AUTH_ROUTES.signIn, request.nextUrl);
    signInUrl.searchParams.set(CALLBACK_QUERY_NAME, `${pathname}${search}`);
    const redirectResponse = NextResponse.redirect(signInUrl);
    for (const cookie of response.cookies.getAll()) {
      redirectResponse.cookies.set(cookie);
    }
    return redirectResponse;
  }

  return response;
}

export const config = {
  matcher: [
    // Everything except API routes and static files. The two API routes that
    // read a session (/api/session, /api/avatars/*) limit and refresh themselves.
    "/((?!api/|_next/static|_next/image|favicon.ico|assets/|sitemap.xml|robots.txt|manifest|icon|.well-known).*)",
  ],
};

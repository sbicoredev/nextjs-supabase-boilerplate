import { NextResponse } from "next/server";

import { serverEnv } from "~/env/server";
import { getCurrentSession } from "~/server/auth/get-current-session";
import { getIP } from "~/server/get-ip";
import { getApiRateLimit } from "~/server/rate-limit/policies";
import { rateLimitResponse } from "~/server/rate-limit/respond";

/** Lets statically rendered public pages show who is signed in. */
export async function GET() {
  // Outside the proxy matcher, so it limits itself: per IP, then per user.
  if (serverEnv.RATE_LIMIT_ENABLED) {
    const blocked = await rateLimitResponse(
      getApiRateLimit(),
      `ip:${await getIP()}`
    );
    if (blocked) {
      return blocked;
    }
  }
  const session = await getCurrentSession();
  if (session && serverEnv.RATE_LIMIT_ENABLED) {
    const blocked = await rateLimitResponse(
      getApiRateLimit(),
      `user:${session.user.id}`
    );
    if (blocked) {
      return blocked;
    }
  }
  return NextResponse.json(
    { user: session?.user ?? null },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

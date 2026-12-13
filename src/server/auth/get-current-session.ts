import "server-only";

import { eq, sql } from "drizzle-orm";
import { cache } from "react";

import { profiles } from "~/features/auth/server/db-schema";
import { toAuthUser } from "~/features/auth/server/to-auth-user";
import { reportError } from "~/lib/error-reporter";
import { withRls } from "~/server/db/client";
import { createSessionClient } from "~/server/supabase/clients";

/**
 * The only way server code learns who is calling. Two checks:
 * 1. `getClaims()` verifies the JWT signature and expiry (never trust
 *    `getSession()` on the server).
 * 2. The profile read is subject to RLS, which returns nothing once the session
 *    has been revoked, has outlived the lifetime limit (private.session_max_age)
 *    or the user was banned, even while the JWT is still valid.
 */
export const getCurrentSession = cache(async () => {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims.session_id) {
    return null;
  }
  const { claims } = data;
  const [profile] = await withRls(claims, (tx) =>
    tx.select().from(profiles).where(eq(profiles.id, claims.sub)).limit(1)
  );
  if (!profile) {
    // Past the lifetime limit, also delete the session row so its refresh
    // token dies and the browser cannot quietly start a new access token.
    // A no-op for revoked and banned sessions.
    try {
      await withRls(claims, (tx) =>
        tx.execute(sql`select private.expire_current_session()`)
      );
    } catch (expireError) {
      reportError(expireError, { scope: "session-expiry" });
    }
    return null;
  }
  return {
    user: toAuthUser(profile),
    session: { id: claims.session_id },
    claims,
  };
});

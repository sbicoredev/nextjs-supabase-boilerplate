import "server-only";

import { cache } from "react";

import { reportError } from "~/lib/error-reporter";
import { toAuthUser } from "~/server/auth/to-auth-user";
import { withRls } from "~/server/db/client";
import { profilesRepo } from "~/server/db/repositories/profiles";
import { rpc } from "~/server/db/rpc";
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
  const profile = await withRls(claims, (tx) =>
    profilesRepo.findById(tx, claims.sub)
  );
  if (!profile) {
    // Past the lifetime limit, also delete the session row so its refresh
    // token dies and the browser cannot quietly start a new access token.
    // A no-op for revoked and banned sessions.
    try {
      await withRls(claims, (tx) => rpc.expireCurrentSession(tx));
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

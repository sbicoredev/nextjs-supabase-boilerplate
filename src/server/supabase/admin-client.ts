import "server-only";

import { createClient } from "@supabase/supabase-js";

import { serverEnv } from "~/env/server";

/**
 * Bypasses RLS. Only for operations Supabase requires it for (ban, delete
 * user, storage cleanup), and only after the caller has been authorized.
 *
 * Importing this module is restricted by a lint rule (biome.json): only the
 * audited `*-service` files and `server/storage/avatars.ts` may use it.
 */
export function createAdminClient() {
  return createClient(serverEnv.SUPABASE_URL, serverEnv.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

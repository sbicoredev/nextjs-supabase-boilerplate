import "server-only";

import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";

import { serverEnv } from "~/env/server";
import { resolveIp } from "~/server/get-ip";

import { authKeyFor } from "./auth-key";
import { sessionCookieOptions } from "./cookie-options";

async function createCookieClient(
  key: string,
  extraHeaders: Record<string, string> = {}
) {
  const cookieStore = await cookies();
  return createServerClient(serverEnv.SUPABASE_URL, key, {
    cookieOptions: sessionCookieOptions,
    global: { headers: extraHeaders },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot set cookies; proxy.ts refreshes them.
        }
      },
    },
  });
}

/** Acts as the signed-in user (publishable key + session cookie). */
export function createSessionClient() {
  return createCookieClient(serverEnv.SUPABASE_PUBLISHABLE_KEY);
}

/** The only part of a Supabase client that `createAuthClient` hands out. */
export type AuthOnlyClient = Pick<SupabaseClient, "auth">;

/**
 * For `supabase.auth.*` calls ONLY (see auth-key.ts). With no session cookie
 * the underlying client carries the secret key, which bypasses RLS. The
 * return type therefore exposes `.auth` and nothing else: there is no way to
 * reach `.from()` or `.storage` with it, so it cannot be misused to read data.
 * The browser's User-Agent must not be forwarded: Supabase rejects secret keys
 * that look like they come from a browser.
 */
export async function createAuthClient(): Promise<AuthOnlyClient> {
  const { key, headers: extra } = authKeyFor(resolveIp(await headers()));
  const client = await createCookieClient(key, extra);
  return { auth: client.auth };
}

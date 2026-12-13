import "server-only";

import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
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

/**
 * For `supabase.auth.*` calls ONLY (see auth-key.ts). With no session cookie
 * this client may carry the secret key, so never use it to read data or files.
 * The browser's User-Agent must not be forwarded: Supabase rejects secret keys
 * that look like they come from a browser.
 */
export async function createAuthClient() {
  const { key, headers: extra } = authKeyFor(resolveIp(await headers()));
  return createCookieClient(key, extra);
}

/**
 * Bypasses RLS. Only for operations Supabase requires it for (ban, delete
 * user), and only after the caller has been authorized.
 */
export function createAdminClient() {
  return createClient(serverEnv.SUPABASE_URL, serverEnv.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

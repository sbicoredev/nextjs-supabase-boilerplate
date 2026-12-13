import { isIP } from "node:net";

import { serverEnv } from "~/env/server";

/**
 * Key and headers for calls to Supabase Auth made on behalf of a visitor. With
 * a known client IP, use the secret key so `Sb-Forwarded-For` is honoured and
 * rate limits apply per visitor instead of to this server as a whole.
 */
export function authKeyFor(ip: string): {
  key: string;
  headers: Record<string, string>;
} {
  return isIP(ip)
    ? {
        key: serverEnv.SUPABASE_SECRET_KEY,
        headers: { "Sb-Forwarded-For": ip },
      }
    : { key: serverEnv.SUPABASE_PUBLISHABLE_KEY, headers: {} };
}

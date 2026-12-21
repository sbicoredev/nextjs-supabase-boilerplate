import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

// Relative on purpose: next.config.ts loads this file before the `~` aliases exist.
import { OAUTH_PROVIDERS } from "../constants/auth";

const DEFAULT_CLIENT_IP_HEADER = "x-forwarded-for";

export const serverEnv = createEnv({
  server: {
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    // --- Supabase (server-only: none of these may be NEXT_PUBLIC_) ---
    SUPABASE_URL: z.url(),
    // The prefixes reject legacy anon/service_role JWTs (deprecated) and catch
    // the two keys being pasted into each other's variable.
    SUPABASE_PUBLISHABLE_KEY: z.string().startsWith("sb_publishable_"),
    SUPABASE_SECRET_KEY: z.string().startsWith("sb_secret_"),
    /** Runtime connection, as the low-privilege `app_server` role. */
    DATABASE_URL: z.url(),
    /** "verify" (TLS with certificate checking) or "disable". Default: disable
     * for local hosts, verify for everything else. */
    /** Connections per server instance. Keep it small behind a transaction pooler. */
    DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),
    DATABASE_SSL: z.enum(["verify", "disable"]).optional(),
    /** PEM of the database CA (Dashboard > Database > SSL). "\n" is allowed; ssl.ts unescapes it. */
    DATABASE_CA_CERT: z.string().optional(),
    /** OAuth buttons to show. Credentials are configured in Supabase Auth. */
    AUTH_OAUTH_PROVIDERS: z
      .string()
      .optional()
      .transform((v) =>
        (v ?? "")
          .split(",")
          .map((entry) => entry.trim())
          .filter((entry): entry is (typeof OAUTH_PROVIDERS)[number] =>
            (OAUTH_PROVIDERS as readonly string[]).includes(entry)
          )
      ),
    /**
     * Defaults to ON in production and OFF elsewhere, so a forgotten variable
     * can't silently disable rate limiting in a real deployment.
     */
    RATE_LIMIT_ENABLED: z
      .enum(["true", "false"])
      .optional()
      .transform((v) =>
        v === undefined ? process.env.NODE_ENV === "production" : v === "true"
      ),
    /**
     * Header carrying the real client IP. It MUST be one your reverse proxy
     * sets/overwrites (e.g. cf-connecting-ip, x-real-ip); a header a client
     * can send freely lets anyone dodge rate limits. Default: x-forwarded-for.
     */
    CLIENT_IP_HEADER: z.string().min(1).default(DEFAULT_CLIENT_IP_HEADER),
    /**
     * Number of trusted reverse proxies that append to x-forwarded-for. The
     * client IP is taken that many entries from the RIGHT, since anything to
     * the left may have been supplied by the client.
     */
    TRUSTED_PROXY_HOPS: z.coerce.number().int().min(1).default(1),
    /** Time window for rate limiting (seconds). */
    RATE_LIMIT_TTL: z.coerce.number().int().positive().default(60),
    /** Page loads per IP in each window. */
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(60),
    /**
     * Next.js background traffic (router prefetches and Server Action calls)
     * has its own, higher limit per window of RATE_LIMIT_TTL. It is counted,
     * never exempt: clients can send the headers that mark such requests.
     */
    BACKGROUND_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
    /** Server Action calls per signed-in user and action, per RATE_LIMIT_TTL. */
    USER_ACTION_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
    /** Limit for /api/session and /api/avatars/* per IP and per user, per RATE_LIMIT_TTL. */
    API_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
    /** Time window for the auth-action limit (seconds). */
    AUTH_RATE_LIMIT_TTL: z.coerce.number().int().positive().default(60),
    /** Sign-in, sign-up and other auth actions per IP in each auth window. */
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),
    UPSTASH_REDIS_REST_URL: z.url().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
  },
  // If you're using Next.js < 13.4.4, you'll need to specify the runtimeEnv manually
  // runtimeEnv: {
  //   DATABASE_URL: process.env.DATABASE_URL,
  //   OPEN_AI_API_KEY: process.env.OPEN_AI_API_KEY,
  // },
  // For Next.js >= 13.4.4, you can just reference process.env:
  experimental__runtimeEnv: process.env,
  /**
   * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially
   * useful for Docker builds.
   */
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  /**
   * Makes it so that empty strings are treated as undefined. `SOME_VAR: z.string()` and
   * `SOME_VAR=''` will throw an error.
   */
  emptyStringAsUndefined: true,
});

// Cross-field checks t3-env's per-field schema can't express: fail at boot
// (like everything else in this file) rather than at the first rate-limited
// request, when the upstash credentials are missing.
if (
  !process.env.SKIP_ENV_VALIDATION &&
  serverEnv.RATE_LIMIT_ENABLED &&
  !(serverEnv.UPSTASH_REDIS_REST_URL && serverEnv.UPSTASH_REDIS_REST_TOKEN)
) {
  throw new Error(
    "Rate limiting is enabled (RATE_LIMIT_ENABLED=true, the default in production) but UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are not set."
  );
}

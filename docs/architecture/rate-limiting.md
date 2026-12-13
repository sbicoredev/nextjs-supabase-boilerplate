# Rate limiting

Rate limiting protects against credential stuffing, one-time-code guessing and
scraping. It uses [Upstash Ratelimit](https://github.com/upstash/ratelimit-js)
with a sliding window, backed by Redis so limits hold across instances.
Supabase Auth has its own per-IP limits as well (`auth.rate_limit` in
`supabase/config.jsonc`); the app's limits sit in front of them.

All limiters are defined in `src/server/rate-limit/policies.ts`. They are
created on first use, not at import time: `next build` and the Docker build run
with `SKIP_ENV_VALIDATION=1`, where t3-env does not apply schema defaults, so
reading `RATE_LIMIT_*` while a module loads would crash page-data collection.

## Every limiter

| Limiter (Redis prefix)                         | Key                                        | Limit                                                                     | Applied by                                                                |
| ---------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| General (`@ratelimit/general`)                 | client IP                                  | `RATE_LIMIT_MAX` per `RATE_LIMIT_TTL` s (default 5 per 60 s)              | `src/proxy.ts` for pages and router prefetches; `rateLimitedPublicAction` |
| Background (`@ratelimit/background`)           | client IP                                  | `BACKGROUND_RATE_LIMIT_MAX` per `RATE_LIMIT_TTL` s (default 100 per 60 s) | `src/proxy.ts` for Server Action calls and browser prefetches             |
| API (`@ratelimit/api`)                         | `ip:<ip>`, then `user:<id>` once signed in | `API_RATE_LIMIT_MAX` per `RATE_LIMIT_TTL` s (default 120 per 60 s)        | `/api/session` and `/api/avatars/*`, which the proxy does not cover       |
| Auth (`@ratelimit/auth`)                       | client IP                                  | `AUTH_RATE_LIMIT_MAX` per `AUTH_RATE_LIMIT_TTL` s (default 5 per 60 s)    | `authRoutesActionClient`: sign-in, sign-up, codes, password reset         |
| Per user (`@ratelimit/user/<user id>`)         | action name, within the user's own prefix  | `RATE_LIMIT_MAX` per `RATE_LIMIT_TTL` s (default 5 per 60 s)              | `rateLimitedAuthenticatedAction` and `adminAction`                        |
| One-time codes, burst (`@ratelimit/otp`)       | e-mail address, lower-cased and trimmed    | 5 per 300 s                                                               | `limitOtpAttempts` (see [below](#one-time-codes))                         |
| One-time codes, daily (`@ratelimit/otp-daily`) | the same e-mail address                    | 20 per 24 h                                                               | `limitOtpAttempts`                                                        |
| Password guesses (`@ratelimit/password`)       | user id                                    | 5 per 900 s                                                               | re-authentication in change password and delete account                   |

Notes on how they combine:

- **The proxy** (`src/proxy.ts`) sees page requests and everything that is not
  excluded by its matcher: not `api/`, `_next/static`, `_next/image`,
  `favicon.ico`, `assets/`, `sitemap.xml`, `robots.txt`, `manifest*`, `icon*` or
  `.well-known`. `/auth/callback` is covered. A Server Action call is a `POST`
  to a page URL, so it passes through the proxy too (background bucket) and is
  then limited again inside the action.
- **Nothing is exempt.** Requests with a `next-action`, `purpose: prefetch` or
  `sec-purpose: prefetch` header are counted in the separate, higher background
  bucket (`src/server/rate-limit/request-kind.ts`). They are not exempt, because
  a client can send any header.
- **Next.js router prefetches are counted as pages.** The classifier also checks
  `next-router-prefetch`, but Next.js removes that header before the proxy runs.
  A request carrying it lands in the general bucket (checked against the built
  app), so a low `RATE_LIMIT_MAX` is used up faster than the page count suggests.
- **Public actions share the page bucket.** `rateLimitedPublicAction` uses the
  general limiter with the same IP key as page loads.
- **Signed-in actions have no per-IP limit of their own**; the proxy's background
  bucket (per IP) and the per-user, per-action limit apply.
- **Per-user keys** put the user in the Redis prefix and the action name in the
  identifier, so each action has its own bucket per user.
- **`/api/health` is deliberately unlimited** so probes keep working. It shares
  one `select 1` per instance for five seconds, so a flood does not become a
  flood of queries.
- **Per-account sign-in lockout does not exist, on purpose.** A lockout would let
  an attacker lock victims out. Sign-in is limited per IP, by the auth limiter
  and by Supabase.

`.env.example` relaxes the general and auth limits to 30 requests per 10 s for
development. The schema defaults are strict on purpose; tune them for real
traffic. The per-user limit reuses `RATE_LIMIT_MAX` and `RATE_LIMIT_TTL`, and a
limit of 5 per minute per action is too low for an app people actually use.

## One-time codes

Supabase limits code checks per IP, not per account. `limitOtpAttempts(email)`
(`src/server/rate-limit/otp.ts`) caps guesses against one address however many
IPs they come from, and is called **before** a code is checked in:

- `verifyEmailOtpAction` (sign-up verification),
- `resetPasswordAction` (password reset),
- `confirmEmailCodeAction` (e-mail change, keyed by the account's current
  address).

It checks the burst limiter first and the daily limiter second, so the daily
counter only sees attempts the burst limit let through. A 6-digit code has a
million values; with codes valid for 300 s that allows at most 5 guesses per code
and 20 per day. A correct code calls `clearOtpAttempts`, which resets both.

Trade-off: anyone can use up an address's attempts and so block its owner from
the code flows until the window passes, because attempts are not tied to a
session. The owner can still sign in with a password. Requesting a new code is
not covered by this limiter; it is limited by the auth limiter per IP and by
Supabase (`email.max_frequency`, `rate_limit.email_sent`).

Password guesses made from inside a session (change password, delete account)
are limited per user: 5 per 15 minutes.

## Enabling and disabling

`RATE_LIMIT_ENABLED` is the master switch. It defaults to **true in production
and false elsewhere**, so a forgotten variable cannot silently disable limiting
in a real deployment. When it is on, `UPSTASH_REDIS_REST_URL` and
`UPSTASH_REDIS_REST_TOKEN` are required: the app refuses to boot without them
(unless `SKIP_ENV_VALIDATION` is set, which only builds should do).

| Environment   | Backend                                                              |
| ------------- | -------------------------------------------------------------------- |
| Local         | Valkey container behind `redis-http-proxy` (`http://localhost:8079`) |
| Production    | Upstash Redis REST URL and token                                     |
| CI end-to-end | disabled (`RATE_LIMIT_ENABLED=false`)                                |

`@upstash/ratelimit` speaks Upstash's REST API, not the Redis protocol, which is
why the compose file includes the REST shim. The limiters have been run against a
local `redis-server` behind a small stand-in REST shim. Neither a real Upstash
database nor the compose shim has been exercised.

## Fail mode

One constant decides what happens when Redis is unreachable: `FAIL_MODE` in
`src/server/rate-limit/check.ts`, currently `"closed"`.

A hung or slow Redis counts as unreachable. `@upstash/ratelimit` does not throw
after its 5 s timeout: it answers `success: true` with `reason: "timeout"`, which
`checkRateLimit` treats as a failure. During such an outage each limited request
waits about 5 s before it is refused.

| Surface                  | Fail closed (default)          | Fail open         |
| ------------------------ | ------------------------------ | ----------------- |
| Proxy and route handlers | HTTP 503 `Service Unavailable` | request continues |
| Server Actions           | "Too many requests" error      | action continues  |

Every failure is reported through `reportError` with scope `rate-limit`. Closed
is the safer default because the risk of unmetered abuse during an outage
usually outweighs a brief error for legitimate users. Change the constant if
your product prefers availability.

`checkRateLimit(limiter, identifier)` returns a discriminated union:
`{ ok: true }`, `{ ok: false, reason: "rate_limited" }` or
`{ ok: false, reason: "backend_unavailable" }`.

When a plain HTTP request is limited the response is 429 with
`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` and
`Retry-After` (`src/server/rate-limit/respond.ts`).

## Client IP resolution

Limits are keyed by IP, so the IP must come from something clients cannot forge.
Next.js 15 and later have no `request.ip`; the app reads a header.

- `src/server/resolve-client-ip.ts` is the pure, unit-tested logic.
- `src/server/get-ip.ts` wraps it with the environment configuration
  (`resolveIp(headers)`, and `getIP()` for Server Actions and route handlers).

| Your setup                                                                          | Configure                                                    |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Proxy sets a single-value header (Cloudflare `cf-connecting-ip`, nginx `X-Real-IP`) | `CLIENT_IP_HEADER=<that header>`. The last value is used     |
| Only `x-forwarded-for` (default)                                                    | `TRUSTED_PROXY_HOPS=<number of proxies you run>` (default 1) |

With `x-forwarded-for`, each trusted proxy appends the address it saw on the
right. The client is therefore the entry `TRUSTED_PROXY_HOPS` places from the
**right**; entries to the left may have been written by the client. Taking the
left-most entry would let anyone choose their own bucket by adding a header. If
the header has fewer entries than `TRUSTED_PROXY_HOPS`, the left-most entry is
used, which is client-controlled when the request did not come through your
proxies: never expose the app without them.

The chosen entry must be an IP address (IPv4 or IPv6; a `:port` suffix or IPv6
brackets are stripped). Anything else, a missing header, or an empty header is
counted in one shared `anonymous` bucket. Symptom of a wrong setup: "everyone is
rate limited together". The usual cause is a wrong header name, a proxy that does
not set it, or a format that is not an IP address.

The same value has a second use. For visitors with a valid IP, the server sends
it to Supabase Auth as `Sb-Forwarded-For` together with the **secret** key
(`src/server/supabase/auth-key.ts`), so Supabase rate-limits the visitor and not
this server. With no valid IP it uses the publishable key and no header, and
Supabase sees only the server's address. See
[Security](../operations/security.md#client-ip-and-proxies).

## Testing

`check.test.ts`, `request-kind.test.ts` and `resolve-client-ip.test.ts` cover the
fail mode, the request classification and the IP logic. `request-kind.test.ts`
tests the classifier alone, so it does not show what Next.js strips beforehand.
The limiters and the Redis path have no automated test; see
[Testing](../guides/testing.md).

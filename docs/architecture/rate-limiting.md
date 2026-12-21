# Rate limiting

Rate limiting protects against credential stuffing, one-time-code guessing and
scraping. It uses [Upstash Ratelimit](https://github.com/upstash/ratelimit-js)
with a sliding window, backed by Redis so limits hold across instances. Supabase
Auth has its own per-IP limits too (`auth.rate_limit` in `supabase/config.jsonc`),
and the app's limits sit in front of them.

Every limit is one row of the `POLICIES` table in
`src/server/rate-limit/policies.ts` (name, limit, window, fail mode). Code never
builds a limiter itself: it calls `rateLimitOrThrow(policy, key)` (Server Actions),
`rateLimitResponse(policy, key)` (proxy and route handlers) or `resetRateLimit`
from `src/server/rate-limit/enforce.ts`. Those honour `RATE_LIMIT_ENABLED` and the
policy's fail mode, so no caller repeats either decision. To add a limit, add a
row and call one of them.

Limiters are created on first use, not at import time. `next build` and the Docker
build run with `SKIP_ENV_VALIDATION=1`, and in that mode t3-env doesn't apply
schema defaults, so reading `RATE_LIMIT_*` while a module loads would crash
page-data collection. That is why `limit` and `window` in the table are functions.

Route handlers use `apiRoute()` (`src/server/api/api-route.ts`), which runs the
standard sequence for the endpoints the proxy skips: per-IP limit, session lookup,
per-user limit, handler.

## Where each limiter applies

```mermaid
flowchart LR
  subgraph Surfaces
    PG["Page requests<br/>and public actions"]
    BG["Server Action calls<br/>and prefetches via the proxy"]
    AP["/api/session<br/>/api/avatars/*"]
    AA["Auth actions"]
    UA["Signed-in actions"]
    OT["Code checks"]
    PW["Password re-checks"]
  end
  PG --> G["General<br/>5 per 60 s, per IP"]
  BG --> B["Background<br/>100 per 60 s, per IP"]
  AP --> A["API<br/>120 per 60 s, per IP then user"]
  AA --> AU["Auth<br/>5 per 60 s, per IP"]
  UA --> U["Per user<br/>5 per 60 s, per action"]
  OT --> O["One-time codes<br/>5 per 5 min and 20 per day, per address"]
  PW --> PS["Password guesses<br/>5 per 15 min, per user"]
```

`/api/health` isn't limited at all. The numbers above are the schema defaults.

## Every limiter

| Policy (Redis prefix)                    | Key                                        | Limit                                                                     | Fails                                                   | Applied by                                                                            |
| ---------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `page` (`@ratelimit/page`)               | client IP                                  | `RATE_LIMIT_MAX` per `RATE_LIMIT_TTL` s (default 60 per 60 s)             | open                                                    | `src/proxy.ts` for pages; `rateLimitedPublicAction` (sign-out)                        |
| `background` (`@ratelimit/background`)   | client IP                                  | `BACKGROUND_RATE_LIMIT_MAX` per `RATE_LIMIT_TTL` s (default 300 per 60 s) | open                                                    | `src/proxy.ts` for Server Action calls and browser prefetches                         |
| `api` (`@ratelimit/api`)                 | `ip:<ip>`, then `user:<id>` once signed in | `API_RATE_LIMIT_MAX` per `RATE_LIMIT_TTL` s (default 120 per 60 s)        | closed                                                  | `apiRoute()`: `/api/session`, `/api/sessions`, `/api/notifications`, `/api/avatars/*` |
| `auth` (`@ratelimit/auth`)               | client IP                                  | `AUTH_RATE_LIMIT_MAX` per `AUTH_RATE_LIMIT_TTL` s (default 5 per 60 s)    | closed                                                  | `authRoutesActionClient`: sign-in, sign-up, codes, password reset                     |
| `userAction` (`@ratelimit/userAction`)   | `<user id>:<action name>`                  | `USER_ACTION_RATE_LIMIT_MAX` per `RATE_LIMIT_TTL` s (default 30 per 60 s) | closed                                                  | `rateLimitedAuthenticatedAction` and `adminAction`                                    |
| `password` (`@ratelimit/password`)       | user id                                    | 5 per 900 s                                                               | closed                                                  | `reauthenticate()` in the settings profile service                                    |
| `otp` (`@ratelimit/otp`)                 | email address, lower-cased and trimmed     | 5 per 300 s                                                               | closed                                                  | `limitOtpAttempts` (see [below](#one-time-codes))                                     |
| `otpDaily` (`@ratelimit/otpDaily`)       | the same email address                     | 20 per 1 d                                                                | closed                                                  | `limitOtpAttempts`                                                                    |
| Password guesses (`@ratelimit/password`) | user id                                    | 5 per 900 s                                                               | re-authentication in change password and delete account |

How they combine:

- **The proxy** (`src/proxy.ts`) sees page requests and everything its matcher
  doesn't exclude. The matcher skips `api/`, `_next/static`, `_next/image`,
  `favicon.ico`, `assets/`, `sitemap.xml`, `robots.txt`, `manifest*`, `icon*` and
  `.well-known`. `/auth/callback` is covered. A Server Action call is a `POST` to
  a page URL, so it passes through the proxy too (background bucket) and is then
  limited again inside the action.
- **Nothing is exempt.** Requests with a `next-action`, `purpose: prefetch` or
  `sec-purpose: prefetch` header are counted in the separate, higher background
  bucket (`src/server/rate-limit/request-kind.ts`). They aren't exempt because a
  client can send any header.
- **Next.js router prefetches count as pages.** The classifier also checks
  `next-router-prefetch`, but Next.js removes that header before the proxy runs.
  A request carrying it lands in the general bucket (checked against the built
  app), so a low `RATE_LIMIT_MAX` gets used up faster than the page count
  suggests.
- **Public actions share the page bucket.** `rateLimitedPublicAction` uses the
  general limiter with the same IP key as page loads.
- **Signed-in actions have no per-IP limit of their own.** The proxy's background
  bucket (per IP) and the per-user, per-action limit apply.
- **Per-user keys** put the user in the Redis prefix and the action name in the
  identifier, so each action has its own bucket per user.
- **`/api/health` is unlimited**, so probes keep working. It shares one `select 1`
  per instance for five seconds, which stops a flood from turning into a flood of
  queries.
- **There's no per-account sign-in lockout.** A lockout would let an attacker lock
  victims out. Sign-in is limited per IP, by the auth limiter and by Supabase.

The defaults are sized for an ordinary app: a person clicking around stays well
under them, while a scraper or a script does not. Tune them for your real traffic;
the per-user, per-action limit has its own variable, `USER_ACTION_RATE_LIMIT_MAX`.

**Fail mode.** If Redis can't be reached, `page` and `background` let the request
through (a limiter outage must not take the whole site down), while every other
policy refuses it (credential stuffing and code guessing are worse than a brief
error). The mode is the `failMode` of the policy row. Limiter errors are reported
without the key, which can be an email address.

## One-time codes

Supabase limits code checks per IP, not per account. `limitOtpAttempts(email)`
(`src/server/rate-limit/otp.ts`) caps guesses against one address no matter how
many IPs they come from. It runs **before** a code is checked in:

- `verifyEmailOtpAction` (sign-up verification),
- `resetPasswordAction` (password reset),
- `confirmEmailCodeAction` (email change, keyed by the account's current address).

It checks the burst limiter first and the daily limiter second, so the daily
counter only sees attempts the burst limit let through. A 6-digit code has a
million values, and with codes valid for 300 s this allows at most 5 guesses per
code and 20 per day. A correct code calls `clearOtpAttempts`, which resets both.

The trade-off: anyone can use up an address's attempts and so block its owner from
the code flows until the window passes, because attempts aren't tied to a session.
The owner can still sign in with a password. Requesting a new code isn't covered by
this limiter. It's limited by the auth limiter per IP and by Supabase
(`email.max_frequency`, `rate_limit.email_sent`).

Password guesses made from inside a session (change password, delete account) are
limited per user: 5 per 15 minutes.

## Enabling and disabling

`RATE_LIMIT_ENABLED` is the master switch. It defaults to **true in production and
false elsewhere**, so a forgotten variable can't silently turn limiting off in a
real deployment. When it's on, `UPSTASH_REDIS_REST_URL` and
`UPSTASH_REDIS_REST_TOKEN` are required, and the app refuses to boot without them
(unless `SKIP_ENV_VALIDATION` is set, which only builds should do).

| Environment   | Backend                                                              |
| ------------- | -------------------------------------------------------------------- |
| Local         | Valkey container behind `redis-http-proxy` (`http://localhost:8079`) |
| Production    | Upstash Redis REST URL and token                                     |
| CI end-to-end | disabled (`RATE_LIMIT_ENABLED=false`)                                |

`@upstash/ratelimit` speaks Upstash's REST API, not the Redis protocol, which is
why the compose file includes a REST shim.

## Fail mode

One constant decides what happens when Redis is unreachable: `FAIL_MODE` in
`src/server/rate-limit/check.ts`, currently `"closed"`.

A hung or slow Redis counts as unreachable. `@upstash/ratelimit` doesn't throw
after its 5 s timeout. It answers `success: true` with `reason: "timeout"`, which
`checkRateLimit` treats as a failure. During such an outage each limited request
waits about 5 s before it's refused.

| Surface                  | Fail closed (default)          | Fail open         |
| ------------------------ | ------------------------------ | ----------------- |
| Proxy and route handlers | HTTP 503 `Service Unavailable` | request continues |
| Server Actions           | "Too many requests" error      | action continues  |

Every failure is reported through `reportError` with scope `rate-limit`. Closed is
the safer default, because the risk of unmetered abuse during an outage usually
outweighs a brief error for legitimate users. Change the constant if your product
cares more about availability.

`checkRateLimit(limiter, identifier)` returns a discriminated union:
`{ ok: true }`, `{ ok: false, reason: "rate_limited" }` or
`{ ok: false, reason: "backend_unavailable" }`.

When a plain HTTP request is limited, the response is 429 with
`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` and
`Retry-After` (`rateLimitResponse` in `src/server/rate-limit/enforce.ts`).

## Client IP resolution

Limits are keyed by IP, so the IP has to come from something clients can't forge.
Next.js 15 and later have no `request.ip`, so the app reads a header.

- `src/server/resolve-client-ip.ts` holds the pure, unit-tested logic.
- `src/server/get-ip.ts` wraps it with the environment configuration
  (`resolveIp(headers)`, and `getIP()` for Server Actions and route handlers).

| Your setup                                                                          | Configure                                                    |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Proxy sets a single-value header (Cloudflare `cf-connecting-ip`, nginx `X-Real-IP`) | `CLIENT_IP_HEADER=<that header>`. The last value is used     |
| Only `x-forwarded-for` (default)                                                    | `TRUSTED_PROXY_HOPS=<number of proxies you run>` (default 1) |

```mermaid
flowchart TD
  H{"Is CLIENT_IP_HEADER<br/>x-forwarded-for?"}
  H -->|"No: single-value header"| L["Use the last value"]
  H -->|"Yes (default)"| F["Take the entry TRUSTED_PROXY_HOPS<br/>places from the right"]
  L --> V{"Is it a valid IP address?"}
  F --> V
  V -->|"Yes"| OK["Rate-limit bucket is that IP<br/>Sent to Supabase as Sb-Forwarded-For<br/>with the secret key"]
  V -->|"No, or header missing"| AN["Shared anonymous bucket<br/>Publishable key, no header"]
```

With `x-forwarded-for`, each trusted proxy appends the address it saw on the
right. So the client is the entry `TRUSTED_PROXY_HOPS` places from the **right**,
and entries to the left may have been written by the client. Taking the left-most
entry would let anyone choose their own bucket by adding a header. If the header
has fewer entries than `TRUSTED_PROXY_HOPS`, the left-most entry is used, which is
client-controlled when the request didn't come through your proxies. Never expose
the app without them.

The chosen entry must be an IP address (IPv4 or IPv6; a `:port` suffix or IPv6
brackets are stripped). Anything else, a missing header or an empty header counts
in one shared `anonymous` bucket. The symptom of a wrong setup is "everyone is rate
limited together". The usual causes are a wrong header name, a proxy that doesn't
set it, or a format that isn't an IP address.

The same value has a second use. For visitors with a valid IP, the server sends it
to Supabase Auth as `Sb-Forwarded-For` together with the **secret** key
(`src/server/supabase/auth-key.ts`), so Supabase rate-limits the visitor and not
this server. With no valid IP it uses the publishable key and no header, and
Supabase sees only the server's address. See
[Security](../operations/security.md#client-ip-and-proxies).

## Testing

`check.test.ts`, `request-kind.test.ts` and `resolve-client-ip.test.ts` cover the
fail mode, the request classification and the IP logic. `request-kind.test.ts`
tests the classifier on its own, so it doesn't show what Next.js strips beforehand.
The limiters and the Redis path have no automated test; see
[Testing](../guides/testing.md).

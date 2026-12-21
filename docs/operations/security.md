# Security

What the template does for you, what you have to configure, what it doesn't do, and
how to report a problem. To report a vulnerability privately, see
[`SECURITY.md`](../../SECURITY.md). The database side (roles, RLS, grants, session
lifetime) is in [Database security](../architecture/database-security.md).

Where a claim says "checked by a test", the test is named. Some properties can only
be confirmed on a real hosted project; those are collected in
[Check on a hosted project](deployment.md#check-on-a-hosted-project).

```mermaid
flowchart TD
  H["Headers and CSP<br/>next.config.ts"] --> P["proxy.ts<br/>IP rate limit, session refresh"]
  P --> I["getCurrentSession()<br/>verified JWT, then profile read under RLS"]
  I --> A["Action client<br/>validation, per-user limit, role"]
  A --> D["Database<br/>grants, RLS, private functions"]
```

## Built-in controls

| Area                 | Control                                                                                                                                                                                                                                                    | Where                                                                                                      |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Headers              | HSTS (2 years, `includeSubDomains`, `preload`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` denying camera, microphone, geolocation                               | `next.config.ts`                                                                                           |
| CSP                  | Static Content-Security-Policy, see [below](#content-security-policy)                                                                                                                                                                                      | `next.config.ts`                                                                                           |
| Browser and Supabase | The browser never talks to Supabase: no browser client, no public Supabase key, `connect-src 'self'`. Session cookies are httpOnly, so page script can't read the tokens                                                                                   | `src/server/supabase/cookie-options.ts`                                                                    |
| Identity             | `getClaims()` verifies the JWT signature; then a profile read under RLS must succeed, which fails for a revoked, banned or expired session even while the token is valid                                                                                   | `src/server/auth/get-current-session.ts`                                                                   |
| Database             | The app logs in as `app_server` (no table privileges, no `BYPASSRLS`) and switches to `authenticated` per transaction. Column grants stop users writing their own role or ban fields                                                                       | [Database security](../architecture/database-security.md), `src/server/db/client.ts`                       |
| Roles                | In `app.profiles`, never in `user_metadata`                                                                                                                                                                                                                | `supabase/migrations`                                                                                      |
| Sessions             | Absolute 7 days, enforced in the database and by the Auth time-box; secure cookies in production; other sessions end on password change, all end on password reset                                                                                         | [Database security](../architecture/database-security.md#session-lifetime)                                 |
| Sign-in and codes    | Email confirmation required; 6-digit codes valid 300 s; password rules in `supabase/config.jsonc` and `passwordValidator`; the sign-up and reset answers don't reveal whether an address has an account                                                    | `supabase/config.jsonc`, `src/features/auth/server/auth-service.ts`                                        |
| Sensitive actions    | Email change needs a code from **both** addresses; password change and account deletion re-check the password (5 guesses per 15 minutes per user); an OAuth-only account must have signed in within 24 hours                                               | `src/features/settings/server/profile-service.ts`                                                          |
| Authorization        | `adminAction` checks the role, the `private.admin_*` functions check it again in the database and refuse the caller's own account; admin pages return 404 to others                                                                                        | [Server actions](../architecture/server-actions.md), `src/server/auth/guards.ts`                           |
| Page checks          | `proxy.ts` is only a first gate. Every dashboard page and layout calls `requireSession()` or `requireAdmin()`, because layouts don't re-render on soft navigation                                                                                          | `src/app/(dashboard)`                                                                                      |
| Rate limiting        | Pages, background requests, Server Actions, API routes, one-time codes per address, password guesses per user; fails closed                                                                                                                                | [Rate limiting](../architecture/rate-limiting.md)                                                          |
| Client IP            | Read from a configured trusted header, never the spoofable left-most `x-forwarded-for` entry, and only if it's an IP address                                                                                                                               | `src/server/resolve-client-ip.ts` (checked by `resolve-client-ip.test.ts`)                                 |
| Input validation     | Zod on every Server Action; no schema accepts a user id or role for the current user                                                                                                                                                                       | `features/*/schemas`                                                                                       |
| Open redirects       | `getSafeRedirectPath` allows only same-origin relative paths; the OAuth callback builds its target from the configured origin, never from the `Host` header                                                                                                | `src/shared/utils/safe-redirect.ts` (checked by `safe-redirect.test.ts`), `src/app/auth/callback/route.ts` |
| Notification links   | `href` must be a path on this site, by the same rule as redirects: `createNotification` rejects others, and the card shows no button for one already stored                                                                                                | `src/features/notification` (checked by `notification-service.test.ts`, `notification-card.test.tsx`)      |
| Uploads              | 2 MiB limit, type from the file's own bytes (PNG, JPEG, WebP; SVG refused), a random object name, a private bucket, served through `/api/avatars` with `nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`. EXIF data is **not** stripped | `src/server/storage`, `src/app/api/avatars` (type check: `image-type.test.ts`)                             |
| Flow cookies         | `sign-up-email` and `email-otp`: httpOnly, `SameSite=Lax`, `Secure` in production, 24 hours                                                                                                                                                                | `src/features/auth/server/cookies.ts`                                                                      |
| Database transport   | TLS with certificate checking for every non-local host                                                                                                                                                                                                     | `src/server/db/ssl.ts` (checked by `ssl.test.ts`)                                                          |
| Secrets              | Validated at boot; only `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_APP_NAME` reach the client bundle; the secret key prefix is checked so the two keys can't be swapped                                                                                        | `src/shared/env`                                                                                           |
| Error handling       | Unexpected errors are masked as "Internal server error." and reported; Auth errors map to fixed messages                                                                                                                                                   | `src/server/actions/client.ts`                                                                             |
| Logging              | No inputs or results in action logs                                                                                                                                                                                                                        | `src/server/actions/middleware/logger.ts`                                                                  |
| Seeding              | `db:seed` refuses a non-local project unless a password is set                                                                                                                                                                                             | `scripts/seed.ts`                                                                                          |
| Containers           | Non-root user, slim base image without build tools, `.env`, `supabase/`, tests and docs excluded from the image                                                                                                                                            | `Dockerfile`, `.dockerignore`                                                                              |
| Supply chain         | Trivy gate on fixable HIGH/CRITICAL findings, `pnpm audit`, Dependabot, the scanner action pinned by SHA                                                                                                                                                   | [CI/CD](ci-cd.md)                                                                                          |
| Indexing             | `/dashboard` and `/api/` disallowed in `robots.txt`                                                                                                                                                                                                        | `src/app/robots.ts`                                                                                        |

## Known limits

These are the gaps, so you can decide what to add:

- **There's no per-account sign-in lockout.** That's intentional, because a lockout
  lets an attacker lock victims out. Sign-in is limited per IP (the app's auth
  limiter and Supabase's own per-IP limits). A slow guesser using many IPs against
  one account isn't stopped by the app. Consider CAPTCHA or MFA if that matters to
  you; neither is wired in.
- **The code-guessing lockout can be abused.** Checks of a one-time code are limited
  per address (5 per 5 minutes, 20 per day). Anyone can use up an address's attempts
  and so block its owner from the code flows (sign-up verification, password reset,
  email change) until the window passes. The owner can still sign in with the
  password. Attempts aren't tied to a session, so the owner can't be told apart from
  the attacker.
- **The app doesn't limit how many emails go to one address.** This covers code
  resend, the password reset request, sign-up, a sign-in to an unconfirmed account
  (which sends a new code) and the email change request (any new address, limited
  per signed-in user). Resends for one address from 8 different IPs all reached
  Auth. Supabase's `email.max_frequency` and `rate_limit.email_sent` are the
  backstop, so make sure the hosted values match.
- **These limits live in the app.** Supabase's Auth API is on the public internet.
  Whoever has the project URL (visible during OAuth sign-in) and the publishable key
  can call it directly and meets only Supabase's own limits. The app never sends the
  key to the browser; keep it that way.
- **EXIF data isn't stripped from uploaded pictures.** A photo can carry GPS
  coordinates and device details. The bucket is private and the avatar route serves
  an object only to its owner and to admins, but the bytes are stored as uploaded.
  Re-encode the image on upload if that matters; there's no image library in the
  template.
- **Passwords are limited to 64 characters, at sign-in too.** `passwordValidator`
  caps passwords at 8 to 64 characters. That's the app's rule, not Supabase's. A
  long password-manager password can't be set, and an account whose password is
  longer can't sign in through the app. The cap is intentional.
- **The CSP allows inline scripts** ([below](#content-security-policy)). It limits
  where scripts and images can load from, but it wouldn't stop an injected inline
  script.
- **The database doesn't check notification links.** The app does: see
  _Notification links_ under [built-in controls](#built-in-controls). SQL that calls
  `private.create_notification` can still store any `href`. The card shows no button
  for one that would leave the site, but other clients of the same table would need
  their own check.
- **`next build` copies `.env` into `.next/standalone/`.** `pnpm start` deletes that
  copy, and the Docker build context excludes `.env`. If you copy the standalone
  folder to a server yourself, delete its `.env` first, because it holds every
  secret, `DIRECT_URL` included.
- **Router prefetches count against the page limit.** Next.js removes the
  `next-router-prefetch` header before the proxy runs
  ([Rate limiting](../architecture/rate-limiting.md)). That's stricter than intended,
  and it can return 429 to ordinary visitors when `RATE_LIMIT_MAX` is low.
- **Admins can read every user's avatar.** The storage policy allows it.
- **`enableSignUp` in `src/configs/auth-config.ts` is an app switch.** Supabase's
  `enable_signup` is what enforces it, so set both.
- **Redis is a hard dependency in production.** The limiters fail closed, so an
  Upstash outage returns 503 for pages and an error for actions. Change `FAIL_MODE`
  in `src/server/rate-limit/check.ts` if you'd rather fail open.

## Content-Security-Policy

The CSP is a **static** header in `next.config.ts`:

```
default-src 'self';
script-src 'self' 'unsafe-inline'            (+ 'unsafe-eval' in development)
style-src 'self' 'unsafe-inline'
img-src 'self' blob: data: https://*.googleusercontent.com https://avatars.githubusercontent.com
font-src 'self' data:
connect-src 'self'
object-src 'none'
base-uri 'self'
form-action 'self'
frame-ancestors 'none'
```

Why it looks like this:

- `'unsafe-inline'` for scripts: Next.js emits inline bootstrap scripts, and the
  policy is static (see below).
- `img-src` lists only the hosts of the OAuth providers' profile pictures (Google
  and GitHub). Uploaded avatars are same-origin (`/api/avatars`). A wildcard
  `https:` would let any user-supplied picture URL load from, and so reveal the
  viewer to, any server. Add a host when you enable another provider.
- `connect-src 'self'` has no Supabase origin, because the browser never calls
  Supabase.
- It's static, not nonce-based. A nonce has to be generated per request, which
  forces every page to render dynamically. The layouts are written so that public
  pages can stay statically rendered, and a static header keeps that option open. In
  the current build most pages are dynamic anyway (`pnpm build` lists `/` and the
  auth pages as dynamic, because they read the session on the server), so a nonce
  would cost less than it first appears. It's still a change to make deliberately.

`/api/avatars/*` gets a stricter policy (`default-src 'none'; sandbox`) from a second
`headers()` entry in `next.config.ts`. It has to live there, because a header set by
the route handler is replaced by the site-wide one.

### Add a third-party origin

Analytics, error trackers, embeds and CDNs must be listed in the matching directive
of `contentSecurityPolicy` in `next.config.ts`, or the browser blocks them:

```ts
"connect-src 'self' https://o123.ingest.sentry.io",
"script-src 'self' 'unsafe-inline' https://plausible.io",
"img-src 'self' blob: data: https://*.googleusercontent.com https://avatars.githubusercontent.com https://images.example.com",
```

After adding any external resource, check the browser console for CSP violations.
The headers are read when the app is built, so rebuild after changing them.

### Tighten it

Follow the
[Next.js CSP guide](https://nextjs.org/docs/app/guides/content-security-policy):

1. **Nonces:** generate a nonce per request in `src/proxy.ts`, put it in the CSP
   (`script-src 'self' 'nonce-...' 'strict-dynamic'`) and drop `'unsafe-inline'` for
   scripts. The cost is that every page is rendered per request (see the note above
   on how many already are).
2. **Subresource Integrity** (experimental in Next.js): a hash-based policy that
   keeps static rendering. Check its current status before relying on it.

The e2e smoke test asserts that the CSP contains `frame-ancestors 'none'`, so a
config change that drops the header is caught.

## HSTS

The header sets `max-age=63072000; includeSubDomains; preload`. Browsers that see it
refuse plain HTTP for your domain and **all its subdomains** for two years. Make
sure everything under the domain serves HTTPS before you deploy, and read the
requirements before submitting the domain to the HSTS preload list.

## Client IP and proxies

The client IP decides three things: the rate-limit bucket, the address stored with
each session (shown on the sessions screen), and the address Supabase Auth
rate-limits (sent as `Sb-Forwarded-For`).

**The trust assumption.** The app trusts one header, chosen by you, and assumes only
your proxy can set it. `CLIENT_IP_HEADER` names the header (default
`x-forwarded-for`). For `x-forwarded-for`, `TRUSTED_PROXY_HOPS` says how many
proxies append to it, and the client is that many entries from the **right**.
Without a proxy you control in front of the app, the header is whatever the client
sent. A visitor could then:

- pick their own rate-limit bucket on every request and so never be limited;
- choose the address Supabase Auth rate-limits, defeating its per-IP limits;
- write any IP into the sessions list.

The Next.js server fills in `x-forwarded-for` with the connection's address only when
a request has none. A value the client sends is kept as it is.

What the code does to limit the damage (`src/server/resolve-client-ip.ts` and
`src/server/supabase/auth-key.ts`):

- The chosen entry must be an IP address. Text that isn't an IP can't become a
  bucket of its own. It lands in the shared `anonymous` bucket.
- `Sb-Forwarded-For` is sent only if the value is a valid IP, and only together with
  the **secret** key (Supabase honours it for secret keys only, and only when it's
  enabled on the hosted project). With no valid IP the publishable key is used and
  no header is sent. Supabase rejects a secret key that arrives with a browser-like
  User-Agent, so the browser's User-Agent is never forwarded.
- If the header has fewer entries than `TRUSTED_PROXY_HOPS`, the left-most entry is
  used. That's client-controlled when a request didn't pass through all your
  proxies.

What you need to do: set `CLIENT_IP_HEADER` or `TRUSTED_PROXY_HOPS` to match your
proxy, make sure the app can't be reached except through it, and test with requests
from two different IPs. Details and examples are in
[Running behind a reverse proxy](deployment.md#running-behind-a-reverse-proxy).

The secret key is used with `Sb-Forwarded-For` for calls to `supabase.auth.*` only.
`createAuthClient` (`src/server/supabase/clients.ts`) enforces this in its return
type: it exposes `.auth` and nothing else, so it cannot read data or files.

## Production checklist

Before launch:

**Secrets and configuration**

- [ ] `SUPABASE_SECRET_KEY` is set only in the server's secret store: not in the
      image, a build argument, a `NEXT_PUBLIC_` variable, the repository or CI logs
- [ ] `SUPABASE_URL` is the hosted project, and both keys are the `sb_` keys of
      that project
- [ ] `NEXT_PUBLIC_APP_URL` uses the final `https` origin, and the image was built
      with it and with `NEXT_PUBLIC_APP_NAME`
- [ ] `NODE_ENV=production` (an env file passed with `--env-file` or compose
      `env_file` must not say `development`)
- [ ] No `.env` file committed to git or shipped in the image
- [ ] A hand-copied `.next/standalone` folder has no `.env` in it

**Database**

- [ ] `pnpm db:push` was applied from `--dry-run`-checked output, and the
      `app_server` password was set with `pnpm db:app-password`
- [ ] `DATABASE_URL` is the pooler string with the user `app_server.<project-ref>`,
      and TLS is verified (`DATABASE_CA_CERT` set)
- [ ] `DIRECT_URL` is not in the app's environment
- [ ] The Data API does not expose `app` or `private`
- [ ] Backups are on for your plan, and you have tried a restore

**Supabase Auth**

- [ ] Every setting in [the table](deployment.md#auth-settings-to-match) matches
      `supabase/config.jsonc`, in particular email confirmation, the 6-digit code
      with a 300 s expiry, double confirmation of email changes, and the redirect
      URL for `/auth/callback`
- [ ] Email templates show `{{ .Token }}`, and sending uses a provider whose limits
      you checked; SPF, DKIM and DMARC are set for the sending domain
- [ ] Sign-up is what you want: `enable_signup` in Supabase (and `enableSignUp` in
      `src/configs/auth-config.ts`)
- [ ] OAuth redirect URIs are registered for the production origin only
- [ ] The [hosted-project checks](deployment.md#check-on-a-hosted-project) all
      passed

**Network and proxy**

- [ ] HTTPS everywhere, including subdomains if HSTS `includeSubDomains` applies
- [ ] `CLIENT_IP_HEADER` points at a header **only your proxy** sets, or
      `TRUSTED_PROXY_HOPS` matches your real proxy count
- [ ] The app is reachable only through the proxy
- [ ] A request from a different IP is limited on its own, not in a shared
      `anonymous` bucket
- [ ] `Sb-Forwarded-For` is enabled on the project

**Rate limiting**

- [ ] `RATE_LIMIT_ENABLED` is on (default in production) with working Upstash
      credentials
- [ ] Limits are tuned (`RATE_LIMIT_*`, `AUTH_RATE_LIMIT_*`, `API_RATE_LIMIT_MAX`);
      the schema defaults are 5 per 60 s, which is too low for real use
- [ ] You decided on `FAIL_MODE` (`src/server/rate-limit/check.ts`) knowingly

**Accounts**

- [ ] `pnpm db:seed` was **not** run; no `admin@example.com` account exists
- [ ] The first admin was promoted with SQL ([steps](deployment.md#first-admin-in-production))
- [ ] You decided about the [known limits](#known-limits), in particular the
      64-character password cap and EXIF data in uploads

**Operations**

- [ ] Migrations run from one place before each deploy
- [ ] `/api/health` is wired to your load balancer or orchestrator
- [ ] Logs are collected, and an error tracker is plugged into
      [`reportError`](observability.md#error-reporting)
- [ ] Dependabot PRs and the Trivy gate are being acted on
- [ ] Template leftovers are replaced: `site-config.ts` author and links, demo
      dashboard data, logos and icons in `public/`

## Hardening ideas beyond the template

- A nonce-based CSP (see above).
- Multi-factor authentication or passkeys, and CAPTCHA on sign-in and sign-up
  (Supabase Auth offers them; the app doesn't wire them in).
- Re-encoding uploaded images, which also removes EXIF data.
- A database constraint on notification `href` values.
- An audit log for admin actions.
- Per-IP limits at the edge (CDN or WAF) in addition to the app's limits.
- Pinning and reviewing GitHub Actions by SHA across the whole workflow.

## Supported versions

Only the latest commit on `main` receives security fixes (see `SECURITY.md`).

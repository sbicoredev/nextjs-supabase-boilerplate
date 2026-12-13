# Routes and endpoints

## Pages

| Path                               | Group         | Access    | Notes                                                                                                                        |
| ---------------------------------- | ------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `/`                                | `(site)`      | public    | landing page; the page calls `getCurrentSession()` on the server, the header and nav (`useSessionUser`) fetch `/api/session` |
| `/signin`                          | `(auth)`      | anonymous | signed-in users are redirected to `/dashboard`. Accepts `?callback-url=`                                                     |
| `/signup`                          | `(auth)`      | anonymous | redirected away when signed in                                                                                               |
| `/verify-email`                    | `(auth)`      | anonymous | needs the `sign-up-email` cookie, else redirects to `/signup`                                                                |
| `/forgot-password`                 | `(auth)`      | anonymous | redirected away when signed in                                                                                               |
| `/reset-password`                  | `(auth)`      | anonymous | needs the `email-otp` cookie, else redirects to `/signin`                                                                    |
| `/dashboard`                       | `(dashboard)` | signed in | overview (sample data)                                                                                                       |
| `/dashboard/notifications`         | `(dashboard)` | signed in | full notification list                                                                                                       |
| `/dashboard/settings/account`      | `(dashboard)` | signed in | profile, picture, email change, delete account                                                                               |
| `/dashboard/settings/security`     | `(dashboard)` | signed in | password, device sessions                                                                                                    |
| `/dashboard/settings/notification` | `(dashboard)` | signed in | delivery preferences                                                                                                         |
| `/dashboard/users`                 | `(dashboard)` | admin     | `?q=` email search, `?page=`; 404 for non-admins                                                                             |
| `/dashboard/permissions`           | `(dashboard)` | admin     | role and permission table (display only); 404 for non-admins                                                                 |

Anonymous visitors requesting `/dashboard/**` are redirected by the proxy to
`/signin?callback-url=<original path and query>`. The original query string is
preserved as one encoded parameter. The proxy only checks that a verified token
exists; every dashboard page then calls `requireSession()` or `requireAdmin()`,
which also confirm in the database that the session is still alive.

Route paths for the auth pages come from `AUTH_ROUTES` in
`src/shared/constants/auth.ts`. Post-action targets are in `AUTH_REDIRECT_PATHS`:

| Event                    | Redirect to       |
| ------------------------ | ----------------- |
| after sign-in            | `/dashboard`      |
| after sign-out           | `/signin`         |
| after sign-up            | `/verify-email`   |
| after email verified     | `/dashboard`      |
| after requesting a reset | `/reset-password` |
| after password reset     | `/signin`         |

Sign-in and OAuth redirects honour a requested target only when it passes
`getSafeRedirectPath` (same-origin relative paths).

## Route handlers

| Method and path                     | Purpose                                                                  | Limits                            |
| ----------------------------------- | ------------------------------------------------------------------------ | --------------------------------- |
| `GET /api/health`                   | Liveness and readiness probe                                             | none, by design                   |
| `GET /api/session`                  | The signed-in user (or `null`) for the header and nav (`useSessionUser`) | API limiter, per IP then per user |
| `GET /api/avatars/<uid>/<id>.<ext>` | Serves a private avatar if Storage RLS lets the caller read it           | API limiter, per IP then per user |
| `GET /auth/callback`                | OAuth return leg: exchanges the code for a session cookie                | proxy page limit                  |

### `GET /api/health`

Checks the database with `select 1` as `app_server`. One probe is shared per
instance for five seconds.

```json
// 200
{ "status": "ok", "timestamp": "2026-12-12T10:00:00.000Z" }
// 503
{ "status": "error", "timestamp": "2026-12-12T10:00:00.000Z" }
```

No error detail is returned. The route requires no authentication and is not
rate limited, so it stays reachable during startup and for container healthchecks.
It deliberately does not check Redis (the limiter fails closed on its own) or
Supabase.

### `GET /api/session`

Returns `{ "user": <AuthUser> | null }` with `Cache-Control: private, no-store`.
`AuthUser` is `id`, `name`, `email`, `image`, `role`, `banned`. It goes through
`getCurrentSession()`, so a revoked or expired session gets `null`.

### `GET /api/avatars/*`

Accepts only `<uuid>/<uuid>.(png|jpg|webp)`; anything else is 404. Anonymous
callers and callers the Storage policy does not allow get 404 (no distinction).
Responses carry the content type chosen from the extension, `nosniff`,
`Cache-Control: private, max-age=3600` and
`Content-Security-Policy: default-src 'none'; sandbox`. Users can read their own
folder; admins can read all.

There is no `/api/auth/*`: the browser never calls Supabase Auth, and all auth
operations are Server Actions. See the [Server actions catalogue](server-actions.md).

## Metadata routes

| Path                    | Source                | Content                                                           |
| ----------------------- | --------------------- | ----------------------------------------------------------------- |
| `/sitemap.xml`          | `src/app/sitemap.ts`  | `/`, `/signin`, `/signup`                                         |
| `/robots.txt`           | `src/app/robots.ts`   | allows `/`, disallows `/dashboard` and `/api/`, links the sitemap |
| `/manifest.webmanifest` | `src/app/manifest.ts` | web app manifest from `siteConfig`                                |

Add public pages to `PUBLIC_PATHS` in `sitemap.ts` for them to be indexed. The
e2e suite checks that every sitemap URL responds with a non-error status.

## Proxy behaviour (`src/proxy.ts`)

The proxy runs on every request except those starting with `api/`,
`_next/static`, `_next/image`, `favicon.ico`, `assets/`, `sitemap.xml`,
`robots.txt`, `manifest`, `icon` or `.well-known`. For matching requests it:

1. resolves the client IP;
2. when rate limiting is on, counts the request: in the background bucket if it
   is a Server Action call or a browser prefetch, otherwise in the page bucket
   (429 with `Retry-After`, or 503 when the backend is down). Nothing is exempt;
3. refreshes the session with `getClaims()` (Server Components cannot set
   cookies) and copies the refreshed cookies, plus any cache headers Supabase
   returns, onto the response;
4. redirects visitors without a verified token from `/dashboard/**` to sign-in.

Signed-in users are redirected away from `/signin`, `/signup` and
`/forgot-password` by those pages, not by the proxy. The proxy never echoes
request headers back in the response.

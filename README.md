# Next.js Supabase Boilerplate

Next.js 16 starter that uses Supabase for Auth, Postgres and Storage, with
Drizzle ORM on the server, row level security (RLS) in the database,
next-safe-action, Tailwind CSS 4, shadcn/ui, Vitest, Playwright and pgTAP.

> **Status.** The port from Better Auth is complete in code. Nothing has run
> against a real Supabase stack or a hosted project; database and browser checks
> used stand-ins. See [What has been verified](#what-has-been-verified) before you
> rely on it.

## Documentation

Run `make help` for developer shortcuts. Full documentation is in
[`docs/`](docs/README.md): [getting started](docs/getting-started/installation.md),
[architecture](docs/architecture/overview.md), [guides](docs/guides/adding-a-feature.md),
[reference](docs/reference/environment-variables.md),
[operations](docs/operations/deployment.md) and
[contributing](docs/contributing/development-workflow.md).

## How it fits together

- **The browser never talks to Supabase.** There is no browser Supabase client
  and no public Supabase key. Sign-in, sign-up, codes, password changes and
  uploads all go through Server Actions. The session lives in httpOnly cookies
  that `@supabase/ssr` writes on the server.
- **The server learns who is calling in one place**: `getClaims()` (a verified
  JWT), then a profile read under RLS. A revoked session, a banned user or a
  session older than 7 days reads nothing, even while the token is still valid.
- **The database is the authority.** The app connects as `app_server`, a role
  with no table privileges that switches to `authenticated` for each
  transaction. Tables are in schema `app`, privileged functions in schema
  `private`; neither is exposed to the Supabase Data API. Roles live in
  `app.profiles`, never in `user_metadata`.

Details: [architecture overview](docs/architecture/overview.md),
[database security](docs/architecture/database-security.md).

## Tech stack

| Layer          | Technology                                                                |
| -------------- | ------------------------------------------------------------------------- |
| Framework      | Next.js 16 (App Router, RSC)                                              |
| Language       | TypeScript (strict)                                                       |
| Auth           | Supabase Auth: email + password, 6-digit email codes, Google/GitHub OAuth |
| Database       | Supabase Postgres, Drizzle ORM (server only), RLS                         |
| Storage        | Supabase Storage, private `avatars` bucket                                |
| Validation     | Zod 4                                                                     |
| Server Actions | next-safe-action (middleware chain)                                       |
| Styling        | Tailwind CSS 4 + shadcn/ui                                                |
| State          | TanStack Query (+ Zustand for UI preferences)                             |
| Rate limiting  | Upstash Redis (local: Valkey + REST shim)                                 |
| Email          | Sent by Supabase Auth (templates in `supabase/templates`)                 |
| Lint           | Biome + Ultracite                                                         |
| Testing        | Vitest, Playwright, pgTAP (`supabase test db`)                            |
| Local infra    | Supabase CLI (Postgres, Auth, Storage, Mailpit) + Docker Compose (Valkey) |

Requires **Node >= 26.15**, **pnpm >= 12.29** and Docker (for the local
Supabase stack).

## Features

- **Authentication**: email + password with a 6-digit email code to verify the
  address, password reset by code, session list with per-device revoke.
- **OAuth**: Google and GitHub, optional ([guide](docs/guides/oauth-providers.md)).
- **Account settings**: name, profile picture (private bucket, 2 MiB, PNG, JPEG
  or WebP), change password (current password required, other sessions are
  signed out), change email (a code to each address) and delete account.
- **Notifications**: per-user rows with a bell menu, a full page and delivery
  preferences. New accounts get a welcome notification. This feature is the
  worked example for [adding your own](docs/guides/adding-a-feature.md).
- **Admin**: `/dashboard/users` (search, change role, ban and unban, revoke
  sessions, delete) and `/dashboard/permissions`. Hidden from non-admins and
  enforced by the database, not just the UI.
- **Session lifetime**: sessions end 7 days after sign-in, enforced in the
  database ([trade-off](docs/architecture/database-security.md#session-lifetime)).
- **Security defaults**: rate limiting on pages, background requests, Server
  Actions, API routes, one-time codes and password guesses; CSP and security
  headers; safe redirects; no secrets in the client bundle; no inputs in logs.
- **Ops**: `/api/health`, standalone Docker image, CI, Dependabot.

## Quick start

```bash
pnpm install
pnpm supabase:start         # Postgres, Auth, Storage, Mailpit (needs Docker); prints two keys
cp .env.example .env        # paste the publishable and secret keys into it
pnpm docker:up              # Valkey for rate limiting (optional locally)

# Give the app's database role a password and put the same one in DATABASE_URL
APP_DB_PASSWORD='choose-16-or-more-characters' pnpm db:app-password

pnpm db:seed                # admin@example.com / Admin123! (local stack only)
pnpm dev                    # http://localhost:3000
```

Mail from the local stack arrives in Mailpit at http://localhost:54324.
`pnpm db:reset` recreates the database and loses the `app_server` password:
run `pnpm db:app-password` and `pnpm db:seed` again.

## Scripts

| Script                                    | What it does                                                                                       |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `pnpm dev` / `build` / `start`            | Next.js dev server, production build, run the standalone build                                     |
| `pnpm typecheck` / `lint` / `lint:fix`    | TypeScript, Biome (Ultracite)                                                                      |
| `pnpm test`                               | Unit tests (Vitest)                                                                                |
| `pnpm test:e2e`                           | Playwright; needs the stack, a build and `.env`                                                    |
| `pnpm db:test`                            | pgTAP database tests (`supabase test db`)                                                          |
| `pnpm supabase:start` / `stop` / `status` | Local Supabase stack                                                                               |
| `pnpm db:reset`                           | Recreate the local database from `supabase/migrations`                                             |
| `pnpm db:generate`                        | Write migration SQL for table changes (Drizzle)                                                    |
| `pnpm db:push`                            | `supabase db push --remote`: apply migrations to the linked hosted project (try `--dry-run` first) |
| `pnpm db:app-password` / `db:seed`        | Set the `app_server` password; create the local admin                                              |
| `pnpm docker:up` / `docker:down`          | Valkey + REST shim                                                                                 |

All scripts: [reference](docs/reference/scripts.md), [Makefile](docs/reference/makefile.md).

## Configuration

Every variable is validated at boot ([`src/shared/env`](src/shared/env)).
[`.env.example`](.env.example) is the annotated list; the reference is
[environment variables](docs/reference/environment-variables.md). The ones that
matter most:

| Variable                                           | Purpose                                                                                       |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `SUPABASE_URL`                                     | Supabase API URL                                                                              |
| `SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_SECRET_KEY` | `sb_publishable_...` / `sb_secret_...` keys (the old anon and service_role keys are rejected) |
| `DATABASE_URL`                                     | Runtime connection as `app_server` (hosted: the pooler, user `app_server.<project-ref>`)      |
| `DIRECT_URL`                                       | Owner connection for scripts only                                                             |
| `NEXT_PUBLIC_APP_URL` / `NEXT_PUBLIC_APP_NAME`     | The only values sent to the browser                                                           |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN`                | Rate limiting (required when it is on)                                                        |
| `CLIENT_IP_HEADER` / `TRUSTED_PROXY_HOPS`          | How the client IP is read behind a proxy; also the IP Supabase Auth rate-limits               |

### Running behind a proxy

Rate limits are keyed by client IP, and the same value is sent to Supabase Auth
as `Sb-Forwarded-For`. Configure `CLIENT_IP_HEADER` and `TRUSTED_PROXY_HOPS`
for your proxy and do not expose the app directly: with no trusted proxy the
header is whatever the client sent. See
[security](docs/operations/security.md#client-ip-and-proxies).

## Project structure

```
src/
  app/                    Routing only; pages and layouts call into features and server
    (auth)/ (dashboard)/ (site)/   route groups
    api/                  session, avatars, health
    auth/callback/        OAuth code exchange
  features/               one folder per feature (auth, settings, notification, admin, theme)
  server/
    actions/              next-safe-action client hierarchy, error handling
    auth/                 getCurrentSession, guards, device recording
    db/                   Drizzle client (withRls, asServer), schema aggregator, TLS
    supabase/             server clients, cookie options, Sb-Forwarded-For key choice
    storage/              avatar bucket helpers, image type detection
    rate-limit/           Upstash limiters, request classification, OTP limits
  shared/                 components, validated env, constants, hooks, utils
  configs/                site, dashboard navigation and auth configuration
  proxy.ts                session refresh, page rate limit, first dashboard gate
supabase/
  config.jsonc            local stack and Auth settings
  migrations/             tables (generated), security and session expiry (hand-written)
  templates/              Auth email templates (6-digit codes)
  tests/database/         pgTAP tests
e2e/                      Playwright specs
scripts/                  seed, set-app-password, start-standalone
```

## Server Action clients (`src/server/actions/client.ts`)

```
publicAction                       logging + error handling (no limit by itself)
  rateLimitedPublicAction          + general IP rate limit
  authRoutesActionClient           + stricter auth rate limit (sign-in, sign-up, codes)
  authenticatedAction              + requires a session (no limit by itself)
    rateLimitedAuthenticatedAction + per-user rate limit
      adminAction                  + requires the admin role
```

Throw `ActionError` for messages that are safe to show; anything else is
masked and reported. See [server actions](docs/architecture/server-actions.md).

## Docker

```bash
docker compose up -d                        # Valkey + REST shim only
docker compose --profile app up -d --build  # also the app image, using the Supabase stack on the host
```

The image contains no secrets and no migrations; migrations are applied with
the Supabase CLI. `NEXT_PUBLIC_*` values are build arguments. Details:
[Docker](docs/operations/docker.md).

## Security

Built in: verified-claims identity, RLS with a no-privilege login role, column
grants that stop users writing their own role or ban fields, an absolute
session lifetime, per-IP / per-user / per-email rate limits that fail closed,
CSP and security headers, safe redirects, TLS verification for remote
databases and a private avatar bucket with magic-byte checks. Known limits are
stated plainly (EXIF data in uploaded photos is not stripped; the CSP allows
inline scripts; no per-account sign-in lockout). Read
[security](docs/operations/security.md), which includes the production
checklist, and [SECURITY.md](SECURITY.md) for reporting.

## What has been verified

| Checked                                                                                                                       | How                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Typecheck, lint, unit tests, production build, `pnpm audit --prod`                                                            | Run locally                                                                                                      |
| Migrations, `app_server` login and role switch                                                                                | Run on local Postgres 16 as a non-superuser `postgres`, **stand-in** schemas                                     |
| pgTAP (198 assertions)                                                                                                        | Run on the same database: upstream Auth and Storage migrations, hand-made platform roles. Not the Supabase stack |
| 7 anonymous browser tests                                                                                                     | Run 3 times in a row, stand-in database, preinstalled Chromium                                                   |
| CSP and security headers, env loading under `pnpm start`                                                                      | Run against the built app                                                                                        |
| Rate limits, fail-closed on a refused or hung backend                                                                         | Run with a local `redis-server` behind a stand-in REST shim, not Upstash                                         |
| Session cookie flags, revoked and expired sessions, redirects, notification links                                             | Run against the built app with a **stand-in** Auth endpoint and hand-signed tokens                               |
| Auth, account and admin browser tests (8)                                                                                     | **Not run**; specs only read against the code                                                                    |
| Docker image, compose, CI job `database-and-e2e`                                                                              | **Not run**                                                                                                      |
| Hosted project (pooler login, auth triggers, storage policies, `Sb-Forwarded-For`, dashboard settings, session time-box plan) | **Not checked**: [list](docs/operations/deployment.md#check-on-a-hosted-project)                                 |

Run `pnpm db:test` and `pnpm test:e2e` against the real local stack first.

## CI/CD

GitHub Actions ([`ci.yaml`](.github/workflows/ci.yaml)): typecheck, lint and
unit tests; build; database tests and Playwright against the Supabase CLI
stack; Trivy-scanned Docker image published to GHCR from `main` and tags;
dependency audit. See [CI/CD](docs/operations/ci-cd.md).

## License

See [LICENSE](LICENSE).

# Startline

Startline is a Next.js 16 starter built on Supabase for Auth, Postgres and Storage. On the
server it uses Drizzle ORM and next-safe-action, and the database itself decides
who can see or change what through row level security (RLS). The front end uses
Tailwind CSS 4 and shadcn/ui, and tests run on Vitest, Playwright and pgTAP.

![Startline home page with local setup commands](docs/images/home.png)

## Screenshots

| Sign in (light)                                                   | Sign up (dark)                                       |
| ----------------------------------------------------------------- | ---------------------------------------------------- |
| ![Sign-in form beside the Startline mark](docs/images/signin.png) | ![Sign-up form in dark mode](docs/images/signup.png) |

## Documentation

Run `make help` for developer shortcuts. The full documentation lives in
[`docs/`](docs/README.md): [getting started](docs/getting-started/installation.md),
[architecture](docs/architecture/overview.md), [guides](docs/guides/adding-a-feature.md),
[reference](docs/reference/environment-variables.md),
[operations](docs/operations/deployment.md) and
[contributing](docs/contributing/development-workflow.md).

## How it fits together

```mermaid
flowchart LR
  B["Browser"] -->|"httpOnly cookies"| N["Next.js server"]
  N -->|"publishable or secret key"| A["Supabase Auth"]
  N -->|"as the signed-in user"| S["Supabase Storage"]
  N -->|"login role app_server, RLS"| P[("Postgres")]
```

- **The browser never talks to Supabase.** There's no browser Supabase client and
  no public Supabase key. Sign-in, sign-up, codes, password changes and uploads
  all go through Server Actions, and the session lives in httpOnly cookies that
  `@supabase/ssr` writes on the server.
- **The server finds out who is calling in one place.** It verifies the JWT with
  `getClaims()`, then reads the user's profile under RLS. A revoked session, a
  banned user or a session older than 7 days reads nothing, even if the token
  itself hasn't expired.
- **The database has the final say.** The app connects as `app_server`, a role
  with no table privileges that switches to `authenticated` for each
  transaction. Tables live in schema `app` and privileged functions in schema
  `private`; neither is exposed to the Supabase Data API. Roles are stored in
  `app.profiles`, never in `user_metadata`.

More in the [architecture overview](docs/architecture/overview.md) and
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

You'll need **Node 26+**, **pnpm 12.29** (pinned in `packageManager`; pnpm 10+ switches to it by itself) and Docker (for the local
Supabase stack).

## Features

- **Authentication:** email and password, with a 6-digit email code to verify the
  address and to reset a forgotten password. Users can see their signed-in
  devices and sign out any of them.
- **OAuth:** Google and GitHub, both optional ([guide](docs/guides/oauth-providers.md)).
- **Account settings:** change your name, upload a profile picture (private
  bucket, up to 2 MiB, PNG, JPEG or WebP), change your password (the current one
  is required, and other sessions are signed out), change your email (a code goes
  to each address) and delete your account.
- **Notifications:** per-user notifications with a bell menu, a full page and
  delivery preferences. New accounts get a welcome notification. This feature is
  the worked example for [adding your own](docs/guides/adding-a-feature.md).
- **Admin:** `/dashboard/users` (search, change role, ban and unban, revoke
  sessions, delete) and `/dashboard/permissions`. Both are hidden from non-admins
  and enforced by the database, not just the UI.
- **Session lifetime:** sessions end 7 days after sign-in, and the database
  enforces it ([trade-off](docs/architecture/database-security.md#session-lifetime)).
- **Security defaults:** rate limiting for pages, background requests, Server
  Actions, API routes, one-time codes and password guesses; CSP and other
  security headers; safe redirects; no secrets in the client bundle; no user
  input in logs.
- **Ops:** `/api/health`, a standalone Docker image, CI and Dependabot.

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

Mail from the local stack shows up in Mailpit at http://localhost:54324.
`pnpm db:reset` recreates the database and wipes the `app_server` password, so
run `pnpm db:app-password` and `pnpm db:seed` again afterwards.

**Forking this?** Run `pnpm init:project --slug my-app --name "My App"` first (add
`--dry-run` to preview). It renames the project and nothing in the template points
at anyone else; [Make it yours](docs/getting-started/make-it-yours.md) is the full
checklist.

## Scripts

| Script                                    | What it does                                                                                       |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `pnpm dev` / `build` / `start`            | Next.js dev server, production build, run the standalone build                                     |
| `pnpm typecheck` / `lint` / `lint:fix`    | TypeScript, Biome (Ultracite)                                                                      |
| `pnpm test`                               | Unit tests (Vitest)                                                                                |
| `pnpm deps:check`                         | Layering, cycles and unused code (rev-dep)                                                         |
| `pnpm test:e2e`                           | Playwright; needs the stack, a build and `.env`                                                    |
| `pnpm db:test`                            | pgTAP database tests (`supabase test db`)                                                          |
| `pnpm supabase:start` / `stop` / `status` | Local Supabase stack                                                                               |
| `pnpm db:reset`                           | Recreate the local database from `supabase/migrations`                                             |
| `pnpm db:generate`                        | Write migration SQL for table changes (Drizzle)                                                    |
| `pnpm db:push`                            | `supabase db push --remote`: apply migrations to the linked hosted project (try `--dry-run` first) |
| `pnpm db:app-password` / `db:seed`        | Set the `app_server` password; create the local admin                                              |
| `pnpm docker:up` / `docker:down`          | Valkey + REST shim                                                                                 |
| `pnpm init:project`                       | Rename the template for your fork (slug, name, owner, repo, license holder)                        |

Every script is listed in the [scripts reference](docs/reference/scripts.md), and
the [Makefile](docs/reference/makefile.md) wraps most of them.

## Configuration

The app validates every variable at boot ([`src/shared/env`](src/shared/env)).
[`.env.example`](.env.example) is the annotated list, and the full reference is
[environment variables](docs/reference/environment-variables.md). These are the
ones you'll touch first:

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

Rate limits are keyed by client IP, and the same value goes to Supabase Auth as
`Sb-Forwarded-For`. Set `CLIENT_IP_HEADER` and `TRUSTED_PROXY_HOPS` to match your
proxy, and don't expose the app directly: with no trusted proxy, that header is
whatever the client chose to send. See
[security](docs/operations/security.md#client-ip-and-proxies).

## Project structure

```
src/
  app/                    Routing only; pages and layouts call into features and server
    (auth)/ (dashboard)/ (site)/   route groups
    api/                  session, sessions, notifications, avatars, health (apiRoute)
    auth/callback/        OAuth code exchange
  widgets/                page shell that composes features (dashboard sidebar, site header and footer)
  features/               one folder per feature (auth, settings, notification, admin, theme)
  server/
    api/                  apiRoute(): IP limit, session, user limit for GET endpoints
    actions/              next-safe-action client hierarchy, error handling
    auth/                 getCurrentSession, guards, device recording
    db/                   Drizzle client (withRls, asServer), tables/, repositories/, rpc.ts, TLS
    supabase/             clients (auth-only and admin), cookie options, Sb-Forwarded-For key choice
    storage/              avatar bucket helpers, image type detection
    rate-limit/           POLICIES table, enforce API, request classification, OTP limits
  shared/                 components (incl. form/), domain types, validated env, constants, hooks, utils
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

## Server Action clients

Each action is built on one of the clients in `src/server/actions/client.ts`.
Every client adds something to the one above it, so picking the right one is how
an action gets its rate limit and access control.

```mermaid
flowchart TD
  P["publicAction<br/>logging and error handling"]
  P --> RP["rateLimitedPublicAction<br/>+ page IP rate limit"]
  P --> AR["authRoutesActionClient<br/>+ stricter auth rate limit"]
  P --> A["authenticatedAction<br/>+ requires a session"]
  A --> RA["rateLimitedAuthenticatedAction<br/>+ per-user rate limit"]
  RA --> AD["adminAction<br/>+ requires the admin role"]
```

Throw `ActionError` for messages that are safe to show to the user. Anything
else is masked and reported. See [server actions](docs/architecture/server-actions.md)
and the [dependency rules](docs/architecture/dependency-rules.md) for what may import what.

## Docker

```bash
docker compose up -d                        # Valkey + REST shim only
docker compose --profile app up -d --build  # also the app image, using the Supabase stack on the host
```

The image has no secrets and no migrations; migrations are applied with the
Supabase CLI. `NEXT_PUBLIC_*` values are build arguments. More in
[Docker](docs/operations/docker.md).

## Security

What's built in: identity checks on verified JWT claims, RLS with a login role
that has no privileges, column grants that stop users from writing their own
role or ban fields, an absolute session lifetime, per-IP, per-user and per-email
rate limits that fail closed, CSP and security headers, safe redirects, TLS
verification for remote databases, and a private avatar bucket with magic-byte
checks.

The known limits are written down too. For example, EXIF data in uploaded photos
isn't stripped, the CSP allows inline scripts, and there's no per-account sign-in
lockout. Read [security](docs/operations/security.md), which includes the
production checklist, and [SECURITY.md](SECURITY.md) for how to report a problem.

## CI/CD

GitHub Actions ([`ci.yaml`](.github/workflows/ci.yaml)) runs typecheck, lint and
dependency rules and unit tests; a build; database tests and Playwright against the Supabase CLI
stack; and a Trivy-scanned Docker image that is published to GHCR from `main` and
tags. A dependency audit runs alongside. See [CI/CD](docs/operations/ci-cd.md).

## License

See [LICENSE](LICENSE).

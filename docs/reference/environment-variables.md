# Environment variables

Copy `.env.example` to `.env`. The app validates every variable it reads at boot,
in `src/shared/env/server.ts` and `src/shared/env/client.ts` (t3-env and Zod), so a
missing or malformed value stops the app with a readable error. **Empty strings
count as unset.**

`next.config.ts` imports both modules, so `next build` validates too, unless
`SKIP_ENV_VALIDATION` is set (see [Build-time behaviour](#build-time-behaviour)).

Only `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_APP_NAME` ever reach the browser.
Nothing else may be prefixed `NEXT_PUBLIC_`.

## Application and build-time

| Variable               | Required | Default       | Description                                                                                             |
| ---------------------- | -------- | ------------- | ------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`             | no       | `development` | `development`, `test` or `production`. Production enables `Secure` cookies and rate limiting by default |
| `NEXT_PUBLIC_APP_URL`  | yes      |               | Public origin (a valid URL). **Inlined at build time.** OAuth return URLs are built from it             |
| `NEXT_PUBLIC_APP_NAME` | yes      |               | App name used in titles and the manifest. **Inlined at build time**                                     |

`next build` bakes `NEXT_PUBLIC_*` values into the client bundle. Changing them
means rebuilding, and for Docker they're build arguments. See
[Docker](../operations/docker.md#build-arguments).

## Supabase

| Variable                   | Required | Default | Description                                                                                                        |
| -------------------------- | -------- | ------- | ------------------------------------------------------------------------------------------------------------------ |
| `SUPABASE_URL`             | yes      |         | API URL. Local: `http://127.0.0.1:54321`. Hosted: `https://<project-ref>.supabase.co`                              |
| `SUPABASE_PUBLISHABLE_KEY` | yes      |         | Must start with `sb_publishable_`. Used for ordinary Auth and Storage calls. Legacy `anon` JWTs are rejected       |
| `SUPABASE_SECRET_KEY`      | yes      |         | Must start with `sb_secret_`. **Bypasses RLS.** Server only; never log it. Legacy `service_role` JWTs are rejected |

The prefix checks also catch the two keys being pasted into each other's variable.
For where each key is used, see
[Architecture overview](../architecture/overview.md#two-supabase-keys-used-sparingly).

## Database

| Variable            | Required | Default                                  | Description                                                                                                                                                                                                 |
| ------------------- | -------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`      | yes      |                                          | Runtime connection as the low-privilege role `app_server`. Local: `postgresql://app_server:<password>@127.0.0.1:54322/postgres`. Hosted: the pooler string with the user written `app_server.<project-ref>` |
| `DATABASE_POOL_MAX` | no       | `10`                                     | Connections per server instance. Lower it on serverless, where each instance has its own pool                                                                                                               |
| `DATABASE_SSL`      | no       | `disable` for local hosts, else `verify` | `verify` (TLS with certificate checking) or `disable`. An `sslmode` in the URL is ignored                                                                                                                   |
| `DATABASE_CA_CERT`  | no       |                                          | PEM of the database CA (Dashboard, Database, SSL). `\n` sequences are allowed                                                                                                                               |

`DIRECT_URL` (the owner connection) is read only by scripts. See
[Scripts and test tooling](#scripts-and-test-tooling). The running app never uses
it.

## Sign-in options

| Variable               | Required | Default | Description                                                                                                      |
| ---------------------- | -------- | ------- | ---------------------------------------------------------------------------------------------------------------- |
| `AUTH_OAUTH_PROVIDERS` | no       | none    | Comma-separated buttons to show: `google`, `github`. Other values are dropped. Credentials live in Supabase Auth |

Password rules, code length and expiry, email templates, OAuth credentials and
Auth's own rate limits are **not** app variables. They live in
`supabase/config.jsonc` locally and in the Supabase dashboard when hosted. See
[Email](../guides/email.md) and [OAuth providers](../guides/oauth-providers.md).
You can also switch sign-up off with `enableSignUp` in
`src/configs/auth-config.ts` (switch it off in Supabase too, because that's what
enforces it).

## Rate limiting

| Variable                     | Required                 | Default                            | Description                                                                          |
| ---------------------------- | ------------------------ | ---------------------------------- | ------------------------------------------------------------------------------------ |
| `RATE_LIMIT_ENABLED`         | no                       | `true` in production, else `false` | Master switch. Must be the string `true` or `false`                                  |
| `UPSTASH_REDIS_REST_URL`     | when rate limiting is on |                                    | Upstash REST endpoint (a valid URL). Local: `http://localhost:8079`                  |
| `UPSTASH_REDIS_REST_TOKEN`   | when rate limiting is on |                                    | Upstash REST token                                                                   |
| `RATE_LIMIT_TTL`             | no                       | `60`                               | Window in seconds for the page, background, API and per-user limits                  |
| `RATE_LIMIT_MAX`             | no                       | `60`                               | Page requests per window per IP                                                      |
| `BACKGROUND_RATE_LIMIT_MAX`  | no                       | `300`                              | Server Action calls and browser prefetches per window per IP (counted, never exempt) |
| `USER_ACTION_RATE_LIMIT_MAX` | no                       | `30`                               | Server Action calls per signed-in user and action, per window                        |
| `API_RATE_LIMIT_MAX`         | no                       | `120`                              | The `/api/*` read endpoints and avatars per window, per IP and per user              |
| `AUTH_RATE_LIMIT_TTL`        | no                       | `60`                               | Auth-action window, seconds                                                          |
| `AUTH_RATE_LIMIT_MAX`        | no                       | `5`                                | Sign-in, sign-up, code and reset actions per window per IP                           |

With rate limiting enabled, the app refuses to boot if the two Upstash variables are
missing. `.env.example` loosens the general and auth limits to 30 requests per 10
seconds for local development. The one-time-code and password-guess limits are fixed
in code. See [Rate limiting](../architecture/rate-limiting.md).

## Reverse proxy and client IP

| Variable             | Required | Default           | Description                                                                                                          |
| -------------------- | -------- | ----------------- | -------------------------------------------------------------------------------------------------------------------- |
| `CLIENT_IP_HEADER`   | no       | `x-forwarded-for` | Header carrying the client IP. Must be one only your proxy can set. For a single-value header the last entry is used |
| `TRUSTED_PROXY_HOPS` | no       | `1`               | Trusted proxies appending to `x-forwarded-for`; the client is that many entries from the right. Integer, minimum 1   |

These also decide the IP sent to Supabase Auth as `Sb-Forwarded-For`. The chosen
value must be an IP address, otherwise it's treated as `anonymous`. See
[Deployment](../operations/deployment.md#running-behind-a-reverse-proxy) and
[Security](../operations/security.md#client-ip-and-proxies).

## Scripts and test tooling

Scripts and test tooling read these straight from `process.env`. The app's env
schema doesn't include them, except `SKIP_ENV_VALIDATION`.

| Variable              | Default                  | Used by                                                | Description                                                                                                               |
| --------------------- | ------------------------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `DIRECT_URL`          |                          | `db:app-password`, `db:seed`, `db:studio`, e2e helpers | Owner (`postgres`) connection. Local: `postgresql://postgres:postgres@127.0.0.1:54322/postgres`. Not needed in production |
| `APP_DB_PASSWORD`     |                          | `db:app-password`                                      | Password to set for `app_server` (at least 16 characters). Use the same in `DATABASE_URL`                                 |
| `SEED_ADMIN_EMAIL`    | `admin@example.com`      | `db:seed`                                              | Admin address to create or promote                                                                                        |
| `SEED_ADMIN_PASSWORD` | `Admin123!` (local only) | `db:seed`                                              | Required on any non-local project; the script refuses the default there                                                   |
| `MAILPIT_URL`         | `http://127.0.0.1:54324` | e2e                                                    | Mail catcher API used to read codes                                                                                       |
| `E2E_BASE_URL`        | `http://localhost:3000`  | e2e                                                    | Test a running instance instead of starting `pnpm start`                                                                  |
| `SKIP_ENV_VALIDATION` |                          | builds, Vitest                                         | Skip env validation. Set by the Dockerfile, the CI `build` job and Vitest                                                 |

`scripts/set-app-password.ts` and `scripts/seed.ts` also honour `DATABASE_SSL` and
`DATABASE_CA_CERT`.

## Supabase CLI (local stack only)

| Variable                                                | Description                                                    |
| ------------------------------------------------------- | -------------------------------------------------------------- |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `..._SECRET` | Read by `supabase/config.jsonc` when Google is enabled locally |
| `SUPABASE_AUTH_EXTERNAL_GITHUB_CLIENT_ID`, `..._SECRET` | Same for GitHub                                                |

Export them in the shell that runs `pnpm supabase:start`. The app doesn't read them.

## Docker Compose only

`docker-compose.yaml` reads these for container names, ports and the `app` profile.
The app never reads them directly.

| Variable              | Default                              | Description                                                             |
| --------------------- | ------------------------------------ | ----------------------------------------------------------------------- |
| `APP_PREFIX`          | `nextjs-supabase-boilerplate`        | Container name prefix                                                   |
| `REDIS_PORT`          | `6379`                               | Host port for Valkey (bound to 127.0.0.1)                               |
| `REDIS_PROXY_PORT`    | `8079`                               | Host port for the REST shim (bound to 127.0.0.1)                        |
| `SRH_TOKEN`           | `local-dev-token-not-for-production` | Token shared by the shim and the `app` container                        |
| `DOCKER_SUPABASE_URL` | `http://host.docker.internal:54321`  | `SUPABASE_URL` inside the `app` container                               |
| `DOCKER_DATABASE_URL` | empty                                | `DATABASE_URL` inside the `app` container; must be set for that profile |

Compose and the Makefile also read `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_APP_NAME`
as build arguments.

## Build-time behaviour

`SKIP_ENV_VALIDATION=1` bypasses the schema. The Dockerfile and the CI `build` job
set it, so an image can be built without secrets and promoted across environments.
Two things follow from that:

- t3-env **doesn't apply schema defaults** while it's set. Code that runs at import
  time must not rely on defaults (the rate limiters and the database pool are
  created lazily for this reason).
- The cross-field check (Upstash required when rate limiting is on) is skipped too.

The CI `database-and-e2e` job builds **without** `SKIP_ENV_VALIDATION`, so real
validation runs once per pipeline.

## Adding a variable

1. Add it to the schema in `src/shared/env/server.ts` (or `client.ts` with the
   `NEXT_PUBLIC_` prefix and an entry in `runtimeEnv`).
2. Document it in `.env.example` with a comment.
3. Add it to this page and, if it's user-facing, to the README.
4. If it's a `NEXT_PUBLIC_*` value, add a build argument to the Dockerfile,
   `docker-compose.yaml` and the CI build steps.
5. Use `serverEnv.NAME` in code, never `process.env.NAME`.

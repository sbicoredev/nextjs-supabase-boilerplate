# Deployment

The app is a stateless Node server: either the Docker image built from the
repository's `Dockerfile`, or the standalone build. Around it you need a **hosted
Supabase project** (Auth, Postgres and Storage), a Redis for rate limiting
(Upstash) and HTTPS in front.

```mermaid
flowchart LR
  V["Visitors"] -->|"HTTPS"| P["Reverse proxy<br/>or platform"]
  P --> APP["App instances<br/>stateless Node servers"]
  APP --> SB["Hosted Supabase<br/>Auth, Postgres, Storage"]
  APP --> R[("Upstash Redis<br/>rate limits")]
  CI["A checkout, CI job<br/>or developer machine"] -->|"pnpm db:push"| SB
```

Everything below follows from the code, the migrations and `supabase/config.jsonc`.
Once the first deploy is up, work through
[Check on a hosted project](#check-on-a-hosted-project) before you call it ready.

## What you need

| Component              | Requirement                                                                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App runtime            | The `runner` image, or Node >= 26.15 running the standalone build                                                                                         |
| Supabase project       | Auth, Postgres and Storage. Create it with the same Postgres major version as `db.major_version` in `supabase/config.jsonc` (17)                          |
| Redis (Upstash)        | An Upstash Redis REST URL and token: rate limiting is on by default in production, and the app refuses to boot without them                               |
| Email                  | Sent by Supabase Auth, not by the app. Use your own SMTP provider and check the limits of the built-in mailer for your plan ([Email](../guides/email.md)) |
| HTTPS                  | Terminated by your proxy or platform. HSTS and secure cookies assume it                                                                                   |
| A machine with the CLI | For migrations: a checkout and `pnpm install`. The runtime image has neither migrations nor the Supabase CLI                                              |

If you use the standalone build without Docker, remember that `next build` copies
`.env` into `.next/standalone/`. Delete that copy before moving the folder
anywhere, and give the server real environment variables.

## Deploy plan

Run these steps in order. The first four happen before the app is deployed.

1. **Create the hosted project** and note the project reference and the database
   password.
2. **Configure Auth** in the Supabase dashboard so that it matches
   `supabase/config.jsonc`, which is the reference for the hosted project too. The
   table [below](#auth-settings-to-match) lists what to compare. Paste the five
   HTML files in `supabase/templates/` into the matching email templates. Each one
   shows `{{ .Token }}`, because the app asks for codes, not links.
3. **Link the project and preview the migrations**:

   ```bash
   pnpm exec supabase login
   pnpm exec supabase link --project-ref <project-ref>
   pnpm db:push --dry-run
   ```

   `db:push` is `supabase db push --remote`. In CLI 3.6, `db push` acts on the
   **local** database unless `--remote` is given, so the script always means the
   linked project. Read the dry-run output: it should list the three migrations and
   nothing else.

4. **Apply them, then give the runtime role a password**:

   ```bash
   pnpm db:push
   APP_DB_PASSWORD="$(openssl rand -hex 24)" pnpm db:app-password
   ```

   `db:app-password` connects with `DIRECT_URL` (the owner, `postgres`: the direct
   or session-pooler string from the dashboard) and sets the password of
   `app_server`. Keep that value, because it goes into `DATABASE_URL`. The first
   migration stops with an explicit error if the migration role can't read and
   delete `auth.sessions`.

5. **Build the image** with the production public values (they get baked in):

   ```bash
   docker build \
     --build-arg NEXT_PUBLIC_APP_URL=https://app.example.com \
     --build-arg NEXT_PUBLIC_APP_NAME="My App" \
     -t my-app .
   ```

   Or pull the image CI published to GHCR (it carries whatever the repository
   variables said at build time). No secret is needed at build time.

6. **Start the app** with the environment below, behind your proxy
   ([configure the client IP](#running-behind-a-reverse-proxy) first).
7. **Create the first admin** ([below](#first-admin-in-production)).
8. **Verify.** `GET /api/health` should return `200`. Sign up and check that the
   code arrives, then go through
   [Check on a hosted project](#check-on-a-hosted-project) and the
   [production checklist](security.md#production-checklist).

### Auth settings to match

These are the values in `supabase/config.jsonc`, to compare with the dashboard of
the hosted project. Dashboard labels change, so the names below are the config keys.

| Setting (`auth.*`)                                                                   | Value                                                               |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| `site_url`                                                                           | the public origin, for example `https://app.example.com`            |
| `additional_redirect_urls`                                                           | `https://app.example.com/auth/callback**` (the OAuth return leg)    |
| `enable_signup`, `enable_anonymous_sign_ins`, `enable_manual_linking`                | `true`, `false`, `false` (or off for sign-up if you want it closed) |
| `jwt_expiry`                                                                         | 3600                                                                |
| `enable_refresh_token_rotation`, `refresh_token_reuse_interval`                      | on, 10                                                              |
| `minimum_password_length`, `password_requirements`                                   | 8, lowercase + uppercase + digits                                   |
| `email.enable_confirmations`                                                         | on                                                                  |
| `email.double_confirm_changes`, `secure_password_change`, `require_current_password` | on, on, on                                                          |
| `email.otp_length`, `email.otp_expiry`, `email.max_frequency`                        | 6, 300 seconds, 60 seconds                                          |
| `sessions.timebox`                                                                   | 168h, if the plan offers it (the database limit applies regardless) |
| `rate_limit.*`                                                                       | the four values in the file, or your own                            |
| `email.notification.password_changed`, `email_changed`                               | on, with the templates in `supabase/templates/`                     |
| `external.google`, `external.github`                                                 | only if you list the provider in `AUTH_OAUTH_PROVIDERS`             |

The Data API must not expose the `app` or `private` schemas (`api.schemas` lists
only `public` and `graphql_public`). Keep it that way on the hosted project.

## Production environment

Set these in your platform's secret store, never in the image or in a file in the
repository:

| Variable                                                                                                   | Value                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                                                                                 | `production` (the image sets it; don't override it with `development`)                                                 |
| `SUPABASE_URL`                                                                                             | `https://<project-ref>.supabase.co`                                                                                    |
| `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`                                                          | `sb_publishable_...` and `sb_secret_...`. The secret key bypasses RLS: server only, never `NEXT_PUBLIC_`, never logged |
| `DATABASE_URL`                                                                                             | the **pooler** string with the user written `app_server.<project-ref>` and the password from step 4                    |
| `DATABASE_CA_CERT`                                                                                         | the database CA as PEM (`\n` allowed). TLS is verified for every non-local host unless you set `DATABASE_SSL=disable`  |
| `AUTH_OAUTH_PROVIDERS`                                                                                     | optional: `google`, `github` or both                                                                                   |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                                       | from the Upstash console                                                                                               |
| `RATE_LIMIT_TTL`, `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_*`, `BACKGROUND_RATE_LIMIT_MAX`, `API_RATE_LIMIT_MAX` | tuned for real traffic (schema defaults: 5 per 60 s for pages, auth and per-user actions)                              |
| `CLIENT_IP_HEADER`, `TRUSTED_PROXY_HOPS`                                                                   | see [below](#running-behind-a-reverse-proxy)                                                                           |

`DIRECT_URL` isn't needed at runtime. Leave it out of the app's environment, since
it belongs to the machine that runs `db:app-password`.

The full list is in [Environment variables](../reference/environment-variables.md).

## Running behind a reverse proxy

Rate limits, the IP stored with each session and the IP that Supabase Auth
rate-limits all come from the client IP. Next.js 15 and later can't read it from
the socket, so the app reads a header, and that header must be one **only your
proxy can set**. If clients can send the header freely, they can pick their own
rate-limit bucket and choose the address Supabase sees.

| Your proxy                                                                                                   | Configure                                                                               |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Sets a single-value header (Cloudflare `cf-connecting-ip`; nginx `proxy_set_header X-Real-IP $remote_addr;`) | `CLIENT_IP_HEADER` to that header. The last value is used                               |
| Only appends to `x-forwarded-for`                                                                            | `TRUSTED_PROXY_HOPS` = number of proxies and load balancers you run in front of the app |

For `x-forwarded-for`, the client is the entry `TRUSTED_PROXY_HOPS` places from the
**right**. Each proxy appends what it saw, and everything to its left may have been
written by the client.

```mermaid
flowchart LR
  C["Client<br/>1.2.3.4"] --> CF["Cloudflare"] --> LB["Load balancer"] --> A["App"]
  A -.-> H["x-forwarded-for:<br/>1.2.3.4, cloudflare ip"]
  H -.-> R["TRUSTED_PROXY_HOPS=2<br/>second entry from the right<br/>is the client: 1.2.3.4"]
```

In that setup the app receives `x-forwarded-for: <client>, <cloudflare ip>`. There
are two trusted proxies, so set `TRUSTED_PROXY_HOPS=2`, and the client is the
second entry from the right.

What happens with the chosen value (`src/server/resolve-client-ip.ts` and
`src/server/supabase/auth-key.ts`):

- It must be an IP address (IPv4 or IPv6; a port or IPv6 brackets are stripped).
  Anything else, and a missing header, count in one shared `anonymous` bucket.
- It's sent to Supabase Auth as `Sb-Forwarded-For`, and only together with the
  **secret** key and only when it's a valid IP. With no valid IP the app uses the
  publishable key and sends nothing, so Supabase sees only the server's address.
- Supabase honours `Sb-Forwarded-For` only if it's enabled on the hosted project.
  That setting is on the [list of things to check](#check-on-a-hosted-project).

Don't expose the app's port to the internet around the proxy. A request that skips
the proxy carries whatever header the client wrote, so restrict the origin to your
proxy's addresses.

If every request shares a single `anonymous` bucket, the symptom is "everyone is
rate limited together". The cause is almost always a wrong header name, a proxy
that doesn't set it, or a value that isn't an IP.

More in [Client IP and proxies](security.md#client-ip-and-proxies) and
[Rate limiting](../architecture/rate-limiting.md#client-ip-resolution).

## Health checks and probes

`GET /api/health` returns `200` when the database answers `select 1` as
`app_server`, and `503` otherwise, with no detail in the body. One probe is shared
per instance for five seconds. The image's `HEALTHCHECK` uses it, and you can use
it for Kubernetes readiness and liveness probes or load balancer checks.

It needs no authentication and isn't rate limited. It doesn't check Redis, Supabase
Auth or Storage.

## Scaling out

The app is stateless: sessions live in Supabase, data in Postgres and rate-limit
counters in Redis. You can run several instances behind a load balancer. For that
you need:

- the same environment on every instance;
- a shared Redis (Upstash), so limits are global;
- migrations run once per release from one place, not once per instance.

The Next.js build cache and any ISR cache are per instance.

## Release and rollback

- Tag releases `vX.Y.Z` to get semver image tags from CI.
- Deploy by image tag or digest, not `latest`.
- Apply migrations (`pnpm db:push`) **before** the new app version starts, and write
  them so the previous version still works. See
  [safe schema changes](../guides/database-and-migrations.md#safe-schema-changes).
- Roll back by redeploying the previous image. That's only safe if the schema change
  was backward compatible, because migrations aren't rolled back automatically.

## First admin in production

Don't run `pnpm db:seed` against production. Its default account has a public,
well-known password (the script refuses a non-local project unless you set
`SEED_ADMIN_PASSWORD`, but there's no reason to use it here). Instead, create the
account through the sign-up page, verify the email with the code, then promote it
with SQL as the database owner (the SQL editor of the dashboard, or a `psql` session
on `DIRECT_URL`). The running app can't do this, on purpose:

```sql
update app.profiles set role = 'admin' where email = lower('you@example.com');
```

The role is read from `app.profiles` on every request, so it takes effect at the
next page load. If sign-up is closed (`enableSignUp` in
`src/configs/auth-config.ts`), create the user in the Supabase dashboard first.

## Post-deploy smoke test

```bash
curl -fsS https://app.example.com/api/health
curl -sI https://app.example.com/signin | grep -i -E 'content-security-policy|strict-transport'
```

Don't point the Playwright suite at a production project. It needs the Mailpit mail
catcher of the local stack to read codes, and `SUPABASE_SECRET_KEY` and `DIRECT_URL`
to create users. (`E2E_BASE_URL` only makes it skip starting a server.) The
anonymous smoke spec, `e2e/smoke.spec.ts`, needs just a reachable app and database.

## Check on a hosted project

Some properties of a hosted Supabase project can't be confirmed from a local stack.
Check each item below on the hosted project, ideally a staging one, before real
users arrive. There's no automated check, so tick them off in your own copy.

| #   | Check                                                                                                                        | How to check it                                                                                                                                                                                                                                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **The `app_server` grant and the pooler login (`app_server.<project-ref>`)** work, and the role has no privileges of its own | Connect with `DATABASE_URL` through the pooler. `select current_user` returns `app_server`; `select * from app.profiles` fails with "permission denied"; `GET /api/health` is `200`; signing in works. As the owner: `select rolcanlogin, rolinherit, rolbypassrls from pg_roles where rolname = 'app_server'` is `t, f, f` |
| 2   | **The migration role can read and delete `auth.sessions`**, and keeps doing so                                               | The first migration raises if `has_table_privilege('auth.sessions', 'select')` or `'delete'` is false for the role running it, so a successful `db:push` proves it for that moment. The `private` functions run with that role's rights, so confirm it again after Supabase upgrades                                        |
| 3   | **Triggers on `auth.users` still fire** after `revoke all on all functions in schema private from public`                    | Sign up a test user. A row in `app.profiles` (role `user`) and a "Welcome!" notification must exist. If the profile is missing, sign-up would have failed or produced an account the app can't see                                                                                                                          |
| 4   | **Policies on `storage.objects`** exist and behave: owner and admin read, others don't, no anonymous access                  | `select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects'` lists `avatars_select`, `avatars_insert_own`, `avatars_delete_own`. Upload an avatar as one user; another user and an anonymous request must get 404 from `/api/avatars/...`                                                    |
| 5   | **`Sb-Forwarded-For` is enabled** on the project                                                                             | Make Auth requests from two different client IPs through the real proxy and confirm in the Auth logs that Supabase sees each visitor's address rather than the server's. If it doesn't, every visitor shares one Supabase rate-limit bucket                                                                                 |
| 6   | **Dashboard Auth settings match `config.jsonc`**                                                                             | Compare each row of [the table above](#auth-settings-to-match). A code that doesn't arrive, a link instead of a code in an email, or an old password accepted after a change usually means a setting differs                                                                                                                |
| 7   | **The session time-box is available on your plan**                                                                           | Look for the setting in the dashboard. If it's missing, the 7-day limit still holds because the database enforces it (`private.session_max_age()`); only the Auth server's own limit is absent                                                                                                                              |
| 8   | **The CLI ignores `supabase/migrations/meta`**                                                                               | `pnpm db:push --dry-run` must list exactly the three `.sql` files, with no warning about the `meta` folder                                                                                                                                                                                                                  |
| 9   | **OAuth and Upstash** work end to end                                                                                        | OAuth: enable a provider, list it in `AUTH_OAUTH_PROVIDERS`, sign in, land on `/dashboard`. Upstash: with a real URL and token, exceed a limit and expect `429` with `Retry-After`; with a wrong token expect `503` (fail closed)                                                                                           |
| 10  | **Postgres version** matches: `config.jsonc` says 17                                                                         | Create the project with that major version. Run `pnpm db:test` on a real local stack (CI does this in `database-and-e2e`) and against the hosted version                                                                                                                                                                    |

Go through the [production checklist](security.md#production-checklist) before
launch.

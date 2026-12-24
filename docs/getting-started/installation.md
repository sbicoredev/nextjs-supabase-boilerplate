# Installation

Get the app running on your machine with a local Supabase stack.

## Prerequisites

- Node.js 22.22.2+, 24.15+ or 26+ (the Docker image and CI use 26.15), and pnpm 12.29.
  `packageManager` in `package.json` pins pnpm; pnpm 10+ downloads that version
  by itself. Node versions below that floor fail because of the test and lint
  tools (jsdom, ultracite), not Next.js.
- Docker, running. The local Supabase stack and Valkey are both containers.

## Quick start

```bash
pnpm install
pnpm supabase:start
```

`supabase start` applies `supabase/migrations`, starts Auth, Storage and a mail
catcher, and prints the API URL and the two keys (`sb_publishable_...` and
`sb_secret_...`). Next:

```bash
cp .env.example .env     # paste the two keys; SUPABASE_URL is already right for local
pnpm docker:up           # Valkey + REST shim (rate limiting is off by default outside production)
APP_DB_PASSWORD='choose-16-or-more-characters' pnpm db:app-password
```

Put the same password into `DATABASE_URL` in `.env`:
`postgresql://app_server:<password>@127.0.0.1:54322/postgres`.

`app_server` is the role the app logs in as. The migrations create it without a
password, and the script sets one using `DIRECT_URL` (the owner connection). It
refuses passwords shorter than 16 characters.

```bash
pnpm db:seed             # admin@example.com / Admin123!
pnpm dev                 # http://localhost:3000
```

Local ports: API 54321, database 54322, Studio 54323, Mailpit 54324. Emails such
as sign-up codes and password resets land in Mailpit at http://localhost:54324.

## After `pnpm db:reset`

A reset rebuilds the database from the migrations, so `app_server` loses its
password and the seeded admin disappears. Run `pnpm db:app-password` and
`pnpm db:seed` again.

## Seeding

`scripts/seed.ts` creates the admin (or promotes it, if it already exists) through
the Auth admin API. Against a local stack it uses the default password. For any
other project it refuses to run unless `SEED_ADMIN_PASSWORD` is set (and
`SEED_ADMIN_EMAIL`, if you want a different address).

## Checks

```bash
pnpm typecheck && pnpm lint && pnpm deps:check && pnpm test
pnpm db:test             # pgTAP, needs the stack
pnpm build && pnpm test:e2e
```

## Troubleshooting

| Symptom                                                | Likely cause                                                                                                                                               |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App stops at boot with an env error                    | A required variable is missing or malformed; the message names it. Legacy `anon` / `service_role` keys are rejected: use `sb_publishable_` / `sb_secret_`. |
| `password authentication failed for user "app_server"` | `pnpm db:app-password` hasn't been run (or the database was reset), or `DATABASE_URL` has a different password.                                            |
| `permission denied for schema app` from a script       | The script connected as `app_server` without switching roles. Use `DIRECT_URL` for scripts.                                                                |
| Sign-up works but no code arrives                      | Check Mailpit (http://localhost:54324). A new code can be requested once every 60 s per address (`auth.email.max_frequency` in `supabase/config.jsonc`).   |
| 429 or 503 responses                                   | Rate limiting is on and Redis is missing (it fails closed). Run `pnpm docker:up`, or set `RATE_LIMIT_ENABLED=false`.                                       |
| Signed out after 7 days                                | That's the [session lifetime](../architecture/database-security.md#session-lifetime) doing its job.                                                        |

# Scripts

These are the commands defined in `package.json`. Run them with `pnpm <script>`. The
[Makefile](makefile.md) wraps them and adds workflows such as `make setup`.

## Development

| Script  | Command                            | Description                                 |
| ------- | ---------------------------------- | ------------------------------------------- |
| `dev`   | `next dev`                         | Development server (Turbopack) on port 3000 |
| `build` | `next build`                       | Production build with standalone output     |
| `start` | `bash scripts/start-standalone.sh` | Serve the standalone build (see below)      |

`next start` doesn't work with `output: "standalone"`. Instead,
`scripts/start-standalone.sh` copies `public/` and `.next/static` next to
`.next/standalone/server.js` (the same assembly the Dockerfile does) and runs
`node --env-file-if-exists=.env .next/standalone/server.js`. It's safe to run
repeatedly. Run `pnpm build` first.

Node reads `.env` as data, not as a shell script, so `$(...)` or `$` in a value is
never evaluated or expanded. A variable that's already set in the environment wins
over the file, as with Next.js and dotenv. The script also deletes
`.next/standalone/.env`, the copy `next build` makes. Otherwise the server would
load it too, expand `$` in values and keep variables you've removed. `pnpm dev` and
`pnpm build` follow Next.js rules instead, which do expand `$`. Production hosts
should set real environment variables rather than ship a `.env`.

## Quality

| Script             | Command                       | Description                                                                                        |
| ------------------ | ----------------------------- | -------------------------------------------------------------------------------------------------- |
| `lint`             | `ultracite check`             | Biome lint and format check through Ultracite (also formats Markdown)                              |
| `lint:fix`         | `ultracite fix`               | Apply fixes                                                                                        |
| `typecheck`        | `tsc --noEmit`                | TypeScript strict checking                                                                         |
| `test`             | `vitest run`                  | Unit tests, single run                                                                             |
| `test:watch`       | `vitest`                      | Unit tests in watch mode                                                                           |
| `test:coverage`    | `vitest run --coverage`       | Unit tests with v8 coverage                                                                        |
| `test:integration` | `vitest run integration.test` | Integration tests; each file skips unless its variables are set                                    |
| `deps:check`       | `rev-dep config run`          | Layering, cycles and unused code                                                                   |
| `test:e2e`         | `playwright test`             | End-to-end tests. Needs a build and a running Supabase stack (see [Testing](../guides/testing.md)) |

## Supabase and database

The Supabase CLI is a pinned dev dependency (`supabase` 3.6.0). In this version,
`db reset`, `test db` and `migration up` act on the **local** stack by default.
`db push` needs `--remote` to act on the linked hosted project, which the script
adds for you.

| Script            | Command                           | Description                                                                                                                 |
| ----------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `supabase:start`  | `supabase start`                  | Local Postgres, Auth, Storage, Mailpit and Studio in Docker                                                                 |
| `supabase:stop`   | `supabase stop`                   | Stop them                                                                                                                   |
| `supabase:status` | `supabase status`                 | URLs and keys of the local stack (`-o env` prints them as variables)                                                        |
| `db:reset`        | `supabase db reset`               | Recreate the local database from `supabase/migrations`. Destroys local data                                                 |
| `db:generate`     | `drizzle-kit generate`            | Write a SQL migration from changes to the Drizzle schema                                                                    |
| `db:push`         | `supabase db push --remote`       | Apply pending migrations to the **linked hosted** project (try `--dry-run` first)                                           |
| `db:studio`       | `drizzle-kit studio`              | Drizzle Studio, connected with `DIRECT_URL`                                                                                 |
| `db:app-password` | `tsx scripts/set-app-password.ts` | Set the password of the `app_server` role (see below)                                                                       |
| `db:seed`         | `tsx scripts/seed.ts`             | Create or promote an admin (see below)                                                                                      |
| `db:test`         | `supabase test db`                | Run the pgTAP tests in `supabase/tests/database` against the local database                                                 |
| `init:project`    | `tsx scripts/init-project.ts`     | Rename the template (slug, app name, owner, repo, license holder). See [Make it yours](../getting-started/make-it-yours.md) |

Locally, `supabase start` and `db:reset` apply the migrations. To apply new ones
without resetting, use `pnpm exec supabase migration up`. There's no
`drizzle-kit migrate` step. See
[Database and migrations](../guides/database-and-migrations.md).

## Docker

| Script         | Description                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `docker:up`    | `docker compose up -d`: Valkey and the Redis REST shim (the app is behind a profile)                                     |
| `docker:down`  | `docker compose down`                                                                                                    |
| `docker:build` | Build the app image as `nextjs-supabase-boilerplate`, forwarding `NEXT_PUBLIC_APP_URL` (default `http://localhost:3000`) |
| `docker:run`   | Run that image on port 3000 with `--env-file .env`                                                                       |

See [Docker](../operations/docker.md) for the compose profile and for why
`docker run --env-file` needs some care.

## Tooling

| Script    | Command                      | Description                                                 |
| --------- | ---------------------------- | ----------------------------------------------------------- |
| `ui:add`  | `pnpm dlx shadcn@latest add` | Add a shadcn/ui component, for example `pnpm ui:add dialog` |
| `prepare` | `husky`                      | Installs Git hooks after `pnpm install`                     |

## Git hooks

`.husky/pre-commit` validates the branch name, then runs `lint-staged`, which
executes `ultracite fix` on staged `js`, `jsx`, `ts`, `tsx`, `json`, `jsonc`, `css`,
`scss`, `md` and `mdx` files. See
[Development workflow](../contributing/development-workflow.md).

## Files in `scripts/`

### `set-app-password.ts`

The migrations create the `app_server` role without a password, and this script
sets one: `APP_DB_PASSWORD="$(openssl rand -hex 24)" pnpm db:app-password`. It needs
`DIRECT_URL` (a database owner connection, for example the local `postgres` user, or
on a hosted project the direct or session-pooler string) and refuses a password
shorter than 16 characters. Put the same password in `DATABASE_URL`.

### `seed.ts`

This creates a confirmed user through the Auth admin API (secret key) and sets
`role = 'admin'` on its profile through `DIRECT_URL`, because the running app can't
grant roles. It's safe to run again: an existing user is promoted.

| Variable              | Default                                                                             |
| --------------------- | ----------------------------------------------------------------------------------- |
| `SEED_ADMIN_EMAIL`    | `admin@example.com`                                                                 |
| `SEED_ADMIN_PASSWORD` | `Admin123!`, accepted only when `SUPABASE_URL` points at `127.0.0.1` or `localhost` |

On any other project the script refuses to run unless `SEED_ADMIN_PASSWORD` is set,
because the default is public. It doesn't create demo data, since a new user gets a
welcome notification from the database trigger.

### `start-standalone.sh`

Described under Development above.

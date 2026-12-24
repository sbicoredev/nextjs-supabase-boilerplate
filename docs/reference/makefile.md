# Makefile

Shortcuts for everyday work. The `package.json` scripts remain the source of truth
for single commands. The `Makefile` wraps them and adds multi-step workflows such as
first-time setup and a confirmed local database reset. See [Scripts](scripts.md) for
the underlying pnpm commands.

```bash
make            # same as make help: lists every target
make setup      # first-time setup
make dev
```

You'll need GNU make (or the make 3.81 that ships with macOS), `bash`, pnpm, and
Docker for the Supabase and Redis targets. Linux and macOS are supported. On Windows,
use WSL.

## Workflows

| Target     | What it does                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `setup`    | `env`, `install`, `supabase-start`, then `docker-up`. Run once after cloning. Prints the remaining manual steps                 |
| `check`    | `typecheck`, `lint` and `test`. Run before opening a PR                                                                         |
| `ci`       | `check`, then a build with `SKIP_ENV_VALIDATION=1` and `pnpm audit --prod --audit-level high` (the CI jobs that need no Docker) |
| `e2e`      | `build`, then Playwright. Needs the Supabase stack running and a filled-in `.env`                                               |
| `db-reset` | **Destructive.** Asks for confirmation, then `pnpm db:reset`. The `app_server` password is lost                                 |

`make setup` can't finish by itself. Copy the two keys that `supabase start` prints
into `.env`, then run `make db-app-password APP_DB_PASSWORD=<16+ characters>` (and
put the same password in `DATABASE_URL`), `make db-seed` and `make dev`.

## Targets

### Setup

| Target    | Command or behaviour                                           |
| --------- | -------------------------------------------------------------- |
| `env`     | Copies `.env.example` to `.env`. Does nothing if `.env` exists |
| `install` | `pnpm install --frozen-lockfile`                               |

### Develop

| Target   | Command                                           |
| -------- | ------------------------------------------------- |
| `dev`    | `pnpm dev`                                        |
| `build`  | `pnpm build`                                      |
| `start`  | `pnpm start` (run `make build` first)             |
| `ui-add` | `pnpm ui:add <component>`: `make ui-add c=dialog` |

### Quality

| Target       | Command              |
| ------------ | -------------------- |
| `lint`       | `pnpm lint`          |
| `fix`        | `pnpm lint:fix`      |
| `typecheck`  | `pnpm typecheck`     |
| `test`       | `pnpm test`          |
| `test-watch` | `pnpm test:watch`    |
| `coverage`   | `pnpm test:coverage` |
| `deps-check` | `pnpm deps:check`    |

### Supabase and database

| Target            | Command                                                                    |
| ----------------- | -------------------------------------------------------------------------- |
| `supabase-start`  | `pnpm supabase:start`: Postgres, Auth, Storage, mail. Needs Docker         |
| `supabase-stop`   | `pnpm supabase:stop`                                                       |
| `supabase-status` | `pnpm supabase:status`: URLs and keys                                      |
| `db-test`         | `pnpm db:test`: pgTAP (the stack must be running)                          |
| `db-app-password` | `pnpm db:app-password`; requires `APP_DB_PASSWORD=...` on the command line |
| `db-generate`     | `pnpm db:generate`: migration SQL for table changes                        |
| `db-studio`       | `pnpm db:studio`                                                           |
| `db-seed`         | `pnpm db:seed`: the local admin account                                    |
| `db-reset`        | see Workflows. Prompts `[y/N]`; `CONFIRM=1` skips it                       |

There's no Makefile target for `pnpm db:push` (hosted migrations). Run it by hand, so
it never happens as a side effect of something else.

### Docker: Redis and images

| Target            | Command                                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------------------------- |
| `docker-up`       | `docker compose up -d --wait`: Valkey and the REST shim, waiting for healthchecks                        |
| `docker-down`     | `docker compose down`                                                                                    |
| `docker-ps`       | `docker compose --profile app ps`                                                                        |
| `docker-logs`     | follows logs; restrict with `s=<service>`: `make docker-logs s=valkey`                                   |
| `docker-app`      | `docker compose --profile app up -d --build`: also the app image, against the Supabase stack on the host |
| `docker-app-down` | `docker compose --profile app down`                                                                      |
| `docker-build`    | builds the app image with `NEXT_PUBLIC_*` build arguments                                                |
| `docker-run`      | runs the image with `--env-file .env` on port 3000                                                       |

`docker-run` passes `.env` literally, so remove quotes from values first and point
`SUPABASE_URL`, `DATABASE_URL` and the Upstash URL at addresses reachable from inside
the container. See [Docker](../operations/docker.md#environment-files).

### Cleanup

| Target      | Removes                                                                                         |
| ----------- | ----------------------------------------------------------------------------------------------- |
| `clean`     | `.next`, `coverage`, `playwright-report`, `test-results`, `blob-report`, `tsconfig.tsbuildinfo` |
| `clean-all` | everything in `clean`, plus `node_modules`                                                      |

## Variables

Override them on the command line (`make docker-build IMAGE=my-app`) or in the
environment.

| Variable               | Default                       | Used by                                                         |
| ---------------------- | ----------------------------- | --------------------------------------------------------------- |
| `PNPM`                 | `pnpm`                        | every pnpm-based target                                         |
| `COMPOSE`              | `docker compose`              | compose targets (set to `docker-compose` for the legacy binary) |
| `IMAGE`                | `nextjs-supabase-boilerplate` | `docker-build`, `docker-run`                                    |
| `NEXT_PUBLIC_APP_URL`  | `http://localhost:3000`       | `docker-build` (baked into the bundle)                          |
| `NEXT_PUBLIC_APP_NAME` | `Acme`                        | `docker-build` (baked into the bundle)                          |
| `CONFIRM`              | empty                         | set to `1` to skip the `db-reset` prompt                        |
| `APP_DB_PASSWORD`      |                               | `db-app-password`: the new `app_server` password                |
| `c`                    |                               | `ui-add`: component name                                        |
| `s`                    | empty                         | `docker-logs`: service name                                     |

`docker-build` differs from `pnpm docker:build` in one way: the make target also
forwards `NEXT_PUBLIC_APP_NAME`, while the pnpm script forwards only
`NEXT_PUBLIC_APP_URL`. Both tag the image `nextjs-supabase-boilerplate` (run
`pnpm init:project` to rename it).

## Adding a target

1. Add a `.PHONY: name` line and the rule. Indent recipe lines with a **tab**.
2. Put a `## description` after the prerequisites, because `make help` reads it.
3. Group it under a `##@ Section` heading.
4. If it wraps a pnpm script, call the script rather than copying its command.
5. Add it to this page.

Keep the file free of GNU-only features so it works with the make on macOS.

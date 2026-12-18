# Docker

The repository has a multi-stage `Dockerfile` and a `docker-compose.yaml`. Compose
does **not** run the database: Postgres, Auth, Storage and mail come from the
Supabase CLI (`pnpm supabase:start`). Compose provides the Redis side of rate
limiting and, optionally, the app container.

```mermaid
flowchart LR
  DEV["pnpm dev<br/>on the host"] --> H
  DEV --> SB["Supabase CLI stack<br/>Postgres, Auth, Storage, Mailpit"]
  subgraph Compose["docker compose"]
    H["redis-http-proxy<br/>REST shim"] --> V[("valkey")]
    APP["app container<br/>profile: app"] --> H
  end
  APP -->|"host.docker.internal"| SB
```

## Compose services

| Service            | Image                                | Profile | Purpose                                              |
| ------------------ | ------------------------------------ | ------- | ---------------------------------------------------- |
| `valkey`           | `valkey/valkey:9.2.0-alpine`         | default | Redis-compatible store, healthcheck                  |
| `redis-http-proxy` | `hiett/serverless-redis-http:0.0.10` | default | REST API in front of Valkey for `@upstash/ratelimit` |
| `app`              | built from `Dockerfile`              | `app`   | the application on port 3000                         |

The services share the `backend` bridge network. Valkey (`REDIS_PORT`, default 6379) and the REST shim (`REDIS_PROXY_PORT`, default 8079) are published on
`127.0.0.1` only. `SRH_TOKEN` is the shim's token. The default is a development
value, so change it if the machine is shared.

```bash
pnpm docker:up                              # Valkey and the REST shim
docker compose --profile app up -d --build  # ... and the app container
pnpm docker:down
```

`pnpm docker:up` runs `docker compose up -d` without a profile, so it starts only
the infrastructure you need next to `pnpm dev`.

### How the `app` service differs from `pnpm dev`

The `app` profile expects the Supabase stack to be running on the host and the
`app_server` password to be set (`pnpm db:app-password`). Inside the container,
`127.0.0.1` is the container itself, so the service overrides some values from
`.env`:

| Variable                   | Value inside compose                                                                                                             |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_URL`             | `DOCKER_SUPABASE_URL`, default `http://host.docker.internal:54321`                                                               |
| `DATABASE_URL`             | `DOCKER_DATABASE_URL` (no default: set it, for example `postgresql://app_server:<password>@host.docker.internal:54322/postgres`) |
| `UPSTASH_REDIS_REST_URL`   | `http://redis-http-proxy:80`                                                                                                     |
| `UPSTASH_REDIS_REST_TOKEN` | `SRH_TOKEN`                                                                                                                      |

`host.docker.internal` is mapped to the host through `extra_hosts`. Everything else
comes from `.env` (`env_file`), and a value in `environment` wins over the file.
`.env.example` sets `NODE_ENV=development`, which `env_file` would pass to the
container, so remove that line from any file you use with the container (the image
sets `NODE_ENV=production`).

## The Dockerfile

```mermaid
flowchart LR
  B["base<br/>node slim image"] --> P["pnpm<br/>exact pnpm version"]
  P --> D["deps<br/>pnpm install --frozen-lockfile"]
  D --> BU["builder<br/>pnpm build, standalone"]
  B --> R["runner<br/>final image"]
  BU -->|"standalone output<br/>and static assets"| R
```

| Stage     | Based on              | What it does                                                   |
| --------- | --------------------- | -------------------------------------------------------------- |
| `base`    | `node:<NODE_VERSION>` | Debian 13 "trixie-slim" image without a build toolchain        |
| `pnpm`    | `base`                | Installs an exact pnpm from npm (`PNPM_VERSION`)               |
| `deps`    | `pnpm`                | `pnpm install --frozen-lockfile` with a cache mount; `HUSKY=0` |
| `builder` | `pnpm`                | Copies the source and runs `pnpm build` in standalone mode     |
| `runner`  | `base`                | Final image: standalone server, static assets, non-root user   |

The runtime image:

- Runs as the non-root user `nodejs` (uid 1001).
- Listens on `0.0.0.0:3000` with `NODE_ENV=production` and Next.js telemetry
  disabled.
- Contains the standalone output only: no Supabase CLI, no migrations, no
  `drizzle-kit` and no dev dependencies. `.dockerignore` excludes `supabase/`.
- Has a `HEALTHCHECK` every 30 s (5 s timeout, 10 s start period, 3 retries) that
  fetches `/api/health` and fails unless the status is 200.

The image installs pnpm from npm because Node 25 and later images no longer ship
Corepack. Keep `NODE_VERSION` and `PNPM_VERSION` in the Dockerfile in step with
`package.json` and `.github/workflows/ci.yaml`.

## Build arguments

`NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_APP_NAME` are inlined into the client bundle
by `next build`, so you can't set them with `docker run -e`. Pass them at build time:

```bash
docker build \
  --build-arg NEXT_PUBLIC_APP_URL=https://app.example.com \
  --build-arg NEXT_PUBLIC_APP_NAME="My App" \
  -t nextjs-supabase-boilerplate .
```

The defaults are `http://localhost:3000` and `Acme`. Compose reads them from your
shell or `.env` when you use `--build`. `pnpm docker:build` forwards only
`NEXT_PUBLIC_APP_URL`, so edit the script if you want to add more.

The other build arguments are `NODE_VERSION` (default `26.15.0-trixie-slim`) and
`PNPM_VERSION` (`12.29.0`).

The build runs with `SKIP_ENV_VALIDATION=1`, so **no secrets are needed at build
time**. No Supabase key and no database URL is read or baked in, and one image can
be promoted from staging to production. Only the two `NEXT_PUBLIC_*` values end up in
the client bundle. Everything else is supplied when the container starts.

## Running the image

```bash
docker build -t nextjs-supabase-boilerplate .
docker run --rm -p 3000:3000 --env-file .env nextjs-supabase-boilerplate
```

Or use `pnpm docker:build` and `pnpm docker:run`.

### Environment files

`docker run --env-file` takes values **literally**. Unlike compose and dotenv, it
doesn't strip quotes or trailing `# comments`. In a file for `docker run`, write
plain `KEY=value` lines with no quotes and no `NODE_ENV=development` line.
`DATABASE_CA_CERT` may use `\n` for line breaks.

With `docker run` you also have to point `SUPABASE_URL`, `DATABASE_URL` and the
Upstash URL at addresses reachable from inside the container (for example
`host.docker.internal` for a stack on the host), because nothing overrides them the
way compose does. In production, use your platform's secret store instead of an env
file on disk, and never put `SUPABASE_SECRET_KEY` in an image or a build argument.

## Migrations

The image can't migrate and contains no migrations. Apply them from a checkout with
the Supabase CLI, before the new app version starts:

```bash
pnpm exec supabase link --project-ref <ref>
pnpm db:push --dry-run
pnpm db:push
```

See [Deployment](deployment.md) and
[Database and migrations](../guides/database-and-migrations.md#safe-schema-changes).
Write migrations that the previous app version can tolerate.

## Published images

On pushes to `main` and version tags, CI publishes the app image to GitHub Container
Registry after the vulnerability scan passes:

| Image                    | Contents |
| ------------------------ | -------- |
| `ghcr.io/<owner>/<repo>` | the app  |

```bash
docker pull ghcr.io/<owner>/<repo>:latest
```

The tags are `latest` and `sha-<short>` for `main`, and `1.2.3`, `1.2` and
`sha-<short>` for a `v1.2.3` tag. New GHCR packages are private by default. Set the
repository variables `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_APP_NAME` before
relying on a published image, because they're baked in at build time. See
[CI/CD](ci-cd.md).

## Troubleshooting

| Symptom                                      | Likely cause and fix                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| App container cannot reach the database      | `DATABASE_URL` still points at `127.0.0.1` (compose only overrides it from `DOCKER_DATABASE_URL`) |
| Boot error about `DATABASE_URL`              | `DOCKER_DATABASE_URL` is not set, so the `app` service gets an empty value                        |
| Sign-in fails with a connection error        | `SUPABASE_URL` is unreachable from the container; set `DOCKER_SUPABASE_URL` or the variable       |
| Links and emails show `localhost:3000`       | Image was built without the `NEXT_PUBLIC_*` build args (and Auth `site_url` is not set)           |
| `corepack: not found` in a custom Dockerfile | Node 25+ has no Corepack; install pnpm with `npm install -g`                                      |
| Container marked unhealthy                   | `/api/health` returns 503: the database is unreachable or the `app_server` password is wrong      |
| Everyone gets 429 behind a proxy             | Client IP header misconfigured. See [Deployment](deployment.md#running-behind-a-reverse-proxy)    |
| Boot error about Upstash variables           | Rate limiting is on by default in production; supply Upstash credentials or disable it            |
| Port already in use                          | Change `REDIS_PORT` or `REDIS_PROXY_PORT`                                                         |

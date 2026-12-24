# CI/CD

The pipeline is `.github/workflows/ci.yaml` (GitHub Actions).

```mermaid
flowchart LR
  Q["quality<br/>typecheck, lint, dependency rules, unit tests"] --> E["database-and-e2e<br/>Supabase stack, pgTAP, Playwright"]
  Q --> S["docker-scan<br/>build image, Trivy"]
  S -->|"pushes only"| P["docker-publish<br/>GHCR"]
  E --> P
  A --> P
  B["build"]
  A["audit"]
```

## Triggers

- A push to `main`.
- A push of a tag matching `v*.*.*`.
- Pull requests targeting `main`.

Runs of the same branch or PR cancel earlier ones (`concurrency`). The default token
permission is `contents: read`, and jobs that need more declare it themselves.

Tool versions are set once at the top: `NODE_VERSION: 26.15.0` and
`PNPM_VERSION: 12.29.0`. Keep them identical to `package.json` `engines` and the
Dockerfile.

## Jobs

| Job                | Needs                                      | Runs on       | What it does                                                                                                    |
| ------------------ | ------------------------------------------ | ------------- | --------------------------------------------------------------------------------------------------------------- |
| `quality`          |                                            | every trigger | `pnpm install --frozen-lockfile`, typecheck, lint, dependency rules, unit tests with coverage                   |
| `build`            |                                            | every trigger | `pnpm build` with `SKIP_ENV_VALIDATION=1`, with a `.next/cache` cache                                           |
| `database-and-e2e` | `quality`                                  | every trigger | Starts the Supabase CLI stack, runs pgTAP, builds with real env validation, runs Playwright, uploads the report |
| `docker-scan`      | `quality`                                  | every trigger | Builds the app image (`runner` target) and scans it with Trivy                                                  |
| `docker-publish`   | `docker-scan`, `database-and-e2e`, `audit` | pushes only   | Pushes the app image to GHCR                                                                                    |
| `audit`            |                                            | every trigger | `pnpm audit --prod --audit-level high`                                                                          |

### `quality` and `build`

`quality` is the fast gate: install, `pnpm run typecheck`, `pnpm run lint`,
`pnpm run deps:check` and `pnpm run test:coverage`. `build` runs `pnpm build` with `SKIP_ENV_VALIDATION=1`, the same way
the Dockerfile does, so it needs no secrets and only proves that the build itself
succeeds. Its `.next/cache` cache is keyed on the lockfile, `src/**`, `public/**` and
`next.config.ts`.

### `database-and-e2e`

The job environment is `NODE_ENV=production`, `NEXT_PUBLIC_APP_URL`,
`NEXT_PUBLIC_APP_NAME`, `RATE_LIMIT_ENABLED=false` (the suite doesn't use Redis) and
`SUPABASE_CLI_VERSION` (informational; the CLI that runs is the one pinned in
`package.json`). The steps, in order:

1. Install dependencies.
2. `pnpm exec supabase start` applies `supabase/migrations` and starts Auth, Storage
   and Mailpit.
3. `pnpm db:test` runs the pgTAP files in `supabase/tests/database`.
   (Later, once `.env` exists, a Valkey + REST shim is started and the two
   integration test files run: the database layer and the rate limiter. See
   [Testing](../guides/testing.md#integration-tests-database-layer-and-rate-limiting).)
4. **Configure the app.** The job runs `supabase status -o env` and fails with a
   clear message unless `PUBLISHABLE_KEY` starts with `sb_publishable_` and
   `SECRET_KEY` with `sb_secret_` (so a renamed variable in a future CLI fails
   here). It masks the secret key, generates a random `app_server` password with
   `openssl rand` and masks that too, appends `SUPABASE_URL`, both keys,
   `DATABASE_URL` and `DIRECT_URL` to `.env`, and runs `pnpm db:app-password`.
5. `pnpm build` **with** env validation. This is the only job that builds with the
   real schema.
6. `pnpm exec playwright install --with-deps chromium`.
7. `pnpm test:e2e`. The Playwright config starts `pnpm start` and waits for
   `/api/health`. `scripts/start-standalone.sh` passes `.env` to Node as data, and
   variables already in the job environment (such as `NODE_ENV`) win over the file.
   It first deletes the copy of `.env` that the build leaves in `.next/standalone/`.
8. `supabase stop --no-backup`, always.
9. Upload `playwright-report/` as an artifact for 7 days, unless the run was
   cancelled.

The job runs Playwright with the CI settings from `playwright.config.ts`: one
worker, two retries and the GitHub reporter.

To reproduce it locally, run `pnpm supabase:start`, set up `.env` and the
`app_server` password (see [Installation](../getting-started/installation.md)), then
run `pnpm db:test && pnpm build && pnpm test:e2e`.

### Docker scan

- It builds the app image once with Buildx and the GitHub Actions layer cache, using
  the same build arguments as publishing so layers get reused.
- The **SARIF step** runs Trivy (vulnerabilities only, HIGH and CRITICAL, unfixed
  ignored) and never fails. It then uploads the report to **Security, Code
  scanning**. The upload is skipped for fork PRs and tolerated on private
  repositories without GitHub Advanced Security.
- The **gate step** runs Trivy again and fails the job on HIGH or CRITICAL
  vulnerabilities **that already have a fix**. Vulnerabilities without a fix aren't
  shown, so a base-image issue you can't patch doesn't block CI.
- To accept a finding, add its CVE id to `.trivyignore` with a reason and a review
  date.
- Every action is pinned to a full commit SHA, with the version in a comment.
  Tags can be moved: the scanner's were force-pushed to malicious code in March
  2026. Verify a new SHA yourself before updating it (for example with
  `git ls-remote https://github.com/aquasecurity/trivy-action <tag>`). The scan
  job holds **no registry credentials**.

### Publishing

`docker-publish` runs only after the scan, the database and e2e tests and the audit
pass, and only on pushes (never on pull
requests). It logs in to GHCR with `GITHUB_TOKEN` and needs `packages: write`.

| Event          | Tags                          |
| -------------- | ----------------------------- |
| push to `main` | `latest`, `sha-<short>`       |
| tag `v1.2.3`   | `1.2.3`, `1.2`, `sha-<short>` |

There's one image: `ghcr.io/<owner>/<repo>` (target `runner`). The image name is
lower-cased automatically. There's no migration image, because migrations are
applied with the Supabase CLI (see [Deployment](deployment.md#deploy-plan)).

Set the repository **variables** `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_APP_NAME`
(Settings, Secrets and variables, Actions, Variables). They're build arguments, and
without them `http://localhost:3000` and `Startline` get baked into the published image.

### Audit

`audit` runs `pnpm audit --prod --audit-level high` and fails on high or critical
advisories in production dependencies. It has no `needs`, so it runs alongside
`quality`.

## Dependabot

`.github/dependabot.yml` checks weekly for npm (minor and patch updates grouped into
one PR, up to 10 open), GitHub Actions, Docker and docker-compose.

## Local equivalents

| CI step     | Locally                                |
| ----------- | -------------------------------------- |
| typecheck   | `pnpm typecheck`                       |
| lint        | `pnpm lint`                            |
| rules       | `pnpm deps:check`                      |
| unit tests  | `pnpm test:coverage`                   |
| build       | `SKIP_ENV_VALIDATION=1 pnpm build`     |
| pgTAP       | `pnpm db:test`                         |
| e2e         | `pnpm test:e2e`                        |
| audit       | `pnpm audit --prod --audit-level high` |
| image build | `pnpm docker:build`                    |

`make ci` runs typecheck, lint, the dependency rules, unit tests, the build and the audit, without Docker.

## Changing the pipeline

- Update Node or pnpm versions in the workflow, `Dockerfile` and `package.json`
  together.
- Pin new third-party actions to a commit SHA where they run with elevated
  permissions or touch credentials.
- Keep scanning and publishing in separate jobs so scanner code never sees registry
  credentials.
- Add to `needs` chains deliberately. `database-and-e2e` and `docker-scan` wait on
  `quality`, so a type error fails fast.

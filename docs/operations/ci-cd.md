# CI/CD

The pipeline is `.github/workflows/ci.yaml` (GitHub Actions).

> **The `database-and-e2e` job is UNVERIFIED.** It was written without a Docker
> daemon that could pull images, and it has never run on GitHub. Expect the first
> run to need fixes. The other jobs run commands that were also run locally (see
> [Local equivalents](#local-equivalents)), but the workflow itself has only been
> parsed, not executed.

## Triggers

- Push to `main`.
- Push of a tag matching `v*.*.*`.
- Pull requests targeting `main`.

Runs of the same branch or PR cancel earlier ones (`concurrency`). The default
token permission is `contents: read`; jobs that need more declare it.

Tool versions are set once at the top: `NODE_VERSION: 26.15.0` and
`PNPM_VERSION: 12.29.0`. Keep them identical to `package.json` `engines` and the
Dockerfile.

## Jobs

| Job                | Needs         | Runs on       | What it does                                                                                                                    |
| ------------------ | ------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `quality`          |               | every trigger | `pnpm install --frozen-lockfile`, typecheck, lint, unit tests                                                                   |
| `build`            |               | every trigger | `pnpm build` with `SKIP_ENV_VALIDATION=1`, with a `.next/cache` cache                                                           |
| `database-and-e2e` | `quality`     | every trigger | **UNVERIFIED.** Starts the Supabase CLI stack, runs pgTAP, builds with real env validation, runs Playwright, uploads the report |
| `docker-scan`      | `quality`     | every trigger | Builds the app image (`runner` target) and scans it with Trivy                                                                  |
| `docker-publish`   | `docker-scan` | pushes only   | Pushes the app image to GHCR                                                                                                    |
| `audit`            |               | every trigger | `pnpm audit --prod --audit-level high`                                                                                          |

### `quality` and `build`

`quality` is the fast gate: install, `pnpm run typecheck`, `pnpm run lint`,
`pnpm run test`. `build` runs `pnpm build` with `SKIP_ENV_VALIDATION=1`, the same
way the Dockerfile does, so it needs no secrets and only proves the build itself
succeeds. Its `.next/cache` cache is keyed on the lockfile, `src/**`, `public/**`
and `next.config.ts`.

### `database-and-e2e` (UNVERIFIED)

Job environment: `NODE_ENV=production`, `NEXT_PUBLIC_APP_URL`,
`NEXT_PUBLIC_APP_NAME`, `RATE_LIMIT_ENABLED=false` (the suite does not use Redis)
and `SUPABASE_CLI_VERSION` (informational; the CLI that runs is the one pinned in
`package.json`). Steps, in order:

1. Install dependencies.
2. `pnpm exec supabase start`: applies `supabase/migrations`, starts Auth,
   Storage and Mailpit.
3. `pnpm db:test`: the pgTAP files in `supabase/tests/database`.
4. **Configure the app**: runs `supabase status -o env`, and fails with a clear
   message unless `PUBLISHABLE_KEY` starts with `sb_publishable_` and `SECRET_KEY`
   with `sb_secret_` (so a renamed variable in a future CLI fails here). It masks
   the secret key, generates a random `app_server` password with `openssl rand`,
   masks that too, appends `SUPABASE_URL`, both keys, `DATABASE_URL` and
   `DIRECT_URL` to `.env`, and runs `pnpm db:app-password`.
5. `pnpm build` **with** env validation (this is the only job that builds with the
   real schema).
6. `pnpm exec playwright install --with-deps chromium`.
7. `pnpm test:e2e`: the Playwright config starts `pnpm start` and waits for
   `/api/health`. `scripts/start-standalone.sh` passes `.env` to Node as data;
   variables already in the job environment (such as `NODE_ENV`) win over the
   file. It first deletes the copy of `.env` that the build leaves in
   `.next/standalone/`.
8. `supabase stop --no-backup`, always.
9. Upload `playwright-report/` as an artifact for 7 days, unless cancelled.

What is and is not known about it:

- The variable names it reads from `supabase status -o env` (`PUBLISHABLE_KEY`,
  `SECRET_KEY`, and so on) were only checked as strings inside the CLI binary, not
  by running the CLI.
- Nothing in the job has run on GitHub: not the stack, not pgTAP against the real
  schemas, and not the 15 browser tests (7 in `smoke.spec.ts` need only the app
  and the database; 8 in `auth`, `account` and `admin` need real Auth and mail).
- The job runs Playwright with CI settings from `playwright.config.ts`: one
  worker, two retries, GitHub reporter.

Reproduce it locally: `pnpm supabase:start`, set up `.env` and the `app_server`
password (see [Installation](../getting-started/installation.md)), then
`pnpm db:test && pnpm build && pnpm test:e2e`.

### Docker scan

- Builds the app image once with Buildx and the GitHub Actions layer cache, using
  the same build arguments as publishing so layers are reused.
- **SARIF step**: runs Trivy (vulnerabilities only, HIGH and CRITICAL, unfixed
  ignored) and never fails, then uploads the report to **Security, Code
  scanning**. The upload is skipped for fork PRs and tolerated on private
  repositories without GitHub Advanced Security.
- **Gate step**: runs Trivy again and fails the job on HIGH or CRITICAL
  vulnerabilities **that already have a fix**. Vulnerabilities without a fix are
  not shown, so a base-image issue you cannot patch does not block CI.
- To accept a finding, add its CVE id to `.trivyignore` with a reason and a
  review date.
- The scanner action is pinned to a full commit SHA (v0.36.0, an immutable
  release), because its tags were force-pushed to malicious code in March 2026.
  Verify a new SHA yourself before updating it (for example with
  `git ls-remote https://github.com/aquasecurity/trivy-action <tag>`), and never
  point it at a moving tag. This job holds **no registry credentials**.
- Other third-party actions are pinned by major version, except
  `pnpm/action-setup` and the scanner, which are pinned by SHA.

### Publishing

`docker-publish` runs only after the scan passes and only on pushes (never on pull
requests). It logs in to GHCR with `GITHUB_TOKEN` and needs `packages: write`.

| Event          | Tags                          |
| -------------- | ----------------------------- |
| push to `main` | `latest`, `sha-<short>`       |
| tag `v1.2.3`   | `1.2.3`, `1.2`, `sha-<short>` |

There is one image: `ghcr.io/<owner>/<repo>` (target `runner`). The image name is
lower-cased automatically. There is no migration image; migrations are applied
with the Supabase CLI (see [Deployment](deployment.md#deploy-plan)).

Set the repository **variables** `NEXT_PUBLIC_APP_URL` and
`NEXT_PUBLIC_APP_NAME` (Settings, Secrets and variables, Actions, Variables).
They are build arguments; without them `http://localhost:3000` and `Acme` are
baked into the published image.

### Audit

`audit` runs `pnpm audit --prod --audit-level high` and fails on high or critical
advisories in production dependencies. It has no `needs`, so it runs alongside
`quality`.

## Dependabot

`.github/dependabot.yml` checks weekly for npm (minor and patch updates grouped
into one PR, up to 10 open), GitHub Actions, Docker and docker-compose.

## Local equivalents

| CI step     | Locally                                | Run in the checks made so far                                   |
| ----------- | -------------------------------------- | --------------------------------------------------------------- |
| typecheck   | `pnpm typecheck`                       | yes                                                             |
| lint        | `pnpm lint`                            | yes                                                             |
| unit tests  | `pnpm test`                            | yes                                                             |
| build       | `SKIP_ENV_VALIDATION=1 pnpm build`     | yes, with no `.env` and no `NEXT_PUBLIC_*`, as in CI            |
| pgTAP       | `pnpm db:test`                         | no; the test files ran with `pg_prove` against stand-in schemas |
| e2e         | `pnpm test:e2e`                        | the 7 smoke tests only, stand-in database, temporary config     |
| audit       | `pnpm audit --prod --audit-level high` | yes, no known vulnerabilities on 2026-12-13                     |
| image build | `pnpm docker:build`                    | no                                                              |

`make ci` runs the first three, the build and the audit without Docker.

## Changing the pipeline

- Update Node or pnpm versions in the workflow, `Dockerfile` and `package.json`
  together.
- Pin new third-party actions to a commit SHA where they run with elevated
  permissions or touch credentials.
- Keep scanning and publishing in separate jobs so scanner code never sees
  registry credentials.
- Add a job to `needs` chains deliberately: `database-and-e2e` and `docker-scan`
  wait on `quality`, so a type error fails fast.

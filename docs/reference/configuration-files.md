# Configuration files

What each file in the repository root and in `src/configs` does.

## Application configuration (`src/configs`)

| File                  | Purpose                                                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `site-config.ts`      | Name, URL, locale, description, copyright years, author, social links and repository URL. Name and URL come from `NEXT_PUBLIC_APP_NAME` and `NEXT_PUBLIC_APP_URL`              |
| `dashboard-config.ts` | Sidebar navigation (`dashboardNav`): links, groups and `adminOnly` flags                                                                                                       |
| `auth-config.ts`      | App-side switches only (server-only): `enableSignUp` and `enabledOAuthProviders` (from `AUTH_OAUTH_PROVIDERS`). Password rules, OTP and email settings belong to Supabase Auth |

Edit `site-config.ts` when you rebrand the template, because it still contains the
original author's name and links.

## Next.js

**`next.config.ts`**

- Imports the env modules so `next build` validates configuration.
- Sets `output: "standalone"` for the minimal Docker runtime.
- Sets `poweredByHeader: false`, `compress: true` and `reactStrictMode: true`.
- Sets `images.formats` to AVIF and WebP.
- Turns on `experimental.globalNotFound`, which enables `src/app/global-not-found.tsx`.
- Lists `transpilePackages`: `@t3-oss/env-nextjs` and `@t3-oss/env-core`.
- Adds security headers on every route, including the static
  Content-Security-Policy. See [Security](../operations/security.md).

**`src/proxy.ts`** is the request proxy (rate limit and optimistic redirect). See
[Routes](routes.md#proxy-behaviour-srcproxyts).

**`src/instrumentation.ts`** has `onRequestError`, which forwards uncaught errors to
`reportError`. There's no mailer to verify, because Supabase sends the emails.

## TypeScript (`tsconfig.json`)

- Target ES2022, `moduleResolution: bundler`, `isolatedModules`.
- Very strict: `strict`, `noUncheckedIndexedAccess`, `noImplicitReturns`,
  `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`,
  `noImplicitOverride` and `useUnknownInCatchVariables`.
- `allowJs` and `checkJs` are on.
- Path aliases, which Vitest mirrors: `~/components/*`, `~/constants/*`,
  `~/contexts/*`, `~/env/*`, `~/hooks/*`, `~/lib/*`, `~/utils/*` (all under
  `src/shared/`) and `~/*` (under `src/`).

`types.d.ts` declares global helper types: `Prettify`, `Nullable`, `Nullish`,
`UndefinedToNullable`, `NullableToUndefined` and `NullableToOptional`.

## Lint and format

**`biome.json`** extends Ultracite's `core`, `react` and `next` presets.

- It uses 2 spaces, a line width of 80 and LF line endings.
- Tailwind class sorting is a warning with a safe auto-fix (`cn`, `clsx`, `cva`,
  `twMerge` and friends are recognized).
- Imports are ordered as Node and URL imports, packages, `~/` aliases, then relative
  paths, with a blank line between groups.
- Barrel files, namespace imports and cognitive complexity are warnings. Existing
  barrels carry a `biome-ignore` comment with the reason.
- `e2e/`, `scripts/` and test files relax `useTopLevelRegex` and `noAwaitInLoops`.
- It ignores `node_modules`, `.next`, `dist`, `build`, `public`,
  `supabase/migrations/meta`, `supabase/templates` and `supabase/.temp`.

**`.rev-dep.config.jsonc`** holds the [dependency rules](../architecture/dependency-rules.md).

**`lint-staged`** (in `package.json`) runs `ultracite fix` on staged files, and
**`.husky/pre-commit`** checks the branch name and then runs `lint-staged`.

## Testing

| File                    | Purpose                                                       |
| ----------------------- | ------------------------------------------------------------- |
| `vitest.config.mts`     | jsdom, aliases, placeholder env, coverage settings            |
| `vitest.setup.ts`       | jest-dom matchers and Testing Library cleanup after each test |
| `vitest.server-only.ts` | Empty stub that replaces the `server-only` package in tests   |
| `playwright.config.ts`  | e2e projects, web server, retries, reporters                  |

## Database

| File / directory           | Purpose                                                                                                                                                                                                                                       |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `drizzle.config.ts`        | Schema at `src/server/db/schema.ts`, output to `supabase/migrations`, only the `app` schema (`schemaFilter`), file prefix `supabase`. `DIRECT_URL` is used only by `db:studio`                                                                |
| `supabase/config.jsonc`    | The local Supabase stack and the Auth settings the app relies on (6-digit codes, 7-day time-box, current password required). The hosted project must be set to match: see [Deployment](../operations/deployment.md#check-on-a-hosted-project) |
| `supabase/migrations/`     | Drizzle-generated tables plus hand-written security SQL, applied by the Supabase CLI. `meta/` is Drizzle's journal. Commit all of it                                                                                                          |
| `supabase/templates/`      | HTML for the Auth emails (confirmation, recovery, email change and the two notifications); the first three put the six-digit `{{ .Token }}` in the body                                                                                       |
| `supabase/tests/database/` | pgTAP tests, run by `pnpm db:test`                                                                                                                                                                                                            |

Drizzle only writes migrations and never applies them. See
[Database and migrations](../guides/database-and-migrations.md).

## UI tooling

| File                 | Purpose                                                                                                                                        |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `components.json`    | shadcn/ui: style `base-vega`, RSC on, base color `neutral`, CSS variables, Lucide icons, RTL, path aliases, CSS entry `src/styles/globals.css` |
| `postcss.config.mjs` | Tailwind CSS 4 PostCSS plugin                                                                                                                  |

## Packaging and containers

| File                  | Purpose                                                                                                                                |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `Makefile`            | Shortcuts and multi-step workflows. See [Makefile](makefile.md)                                                                        |
| `package.json`        | Scripts, dependencies, `engines` (Node 22.22.2+/24.15+/26+, pnpm >= 12.29), `packageManager`, `lint-staged`                            |
| `pnpm-workspace.yaml` | Build-script allow list (`allowBuilds`: `@parcel/watcher`, `@swc/core`, `esbuild`, `sharp`) and an Ultracite setting (`skills: false`) |
| `pnpm-lock.yaml`      | Lockfile; CI installs with `--frozen-lockfile`                                                                                         |
| `Dockerfile`          | Multi-stage build: `base`, `pnpm`, `deps`, `builder`, `runner`. No migrator: migrations are applied with the Supabase CLI              |
| `docker-compose.yaml` | Valkey and the Redis REST shim, and an optional `app` profile                                                                          |
| `.dockerignore`       | Keeps tests, docs, markdown, `supabase/`, `.env*` and CI files out of the build context                                                |
| `.env.example`        | Template for every environment variable                                                                                                |
| `.trivyignore`        | Accepted CVEs for the image scan, with reasons                                                                                         |

Keep the Node version in `package.json` (`engines`), `Dockerfile` (`NODE_VERSION`) and
`.github/workflows/ci.yaml` (`NODE_VERSION`) identical, and do the same for the pnpm
version.

## GitHub (`.github/`)

| File                       | Purpose                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------ |
| `workflows/ci.yaml`        | The CI/CD pipeline. See [CI/CD](../operations/ci-cd.md)                              |
| `dependabot.yml`           | Weekly updates for npm (minor and patch grouped), GitHub Actions, Docker and compose |
| `pull_request_template.md` | PR checklist                                                                         |
| `ISSUE_TEMPLATE/`          | `bug_report.yml` and `feature_request.yml`                                           |

## Repository documents

`README.md`, `CONTRIBUTING.md`, `SECURITY.md` and `LICENSE` (MIT) live in the root.
The long-form documentation is in `docs/`.

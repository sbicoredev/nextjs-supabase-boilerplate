# Development workflow

How to propose a change to this repository. The short version is in
[`CONTRIBUTING.md`](../../CONTRIBUTING.md), and this page has the detail.

```mermaid
flowchart LR
  B["Create a branch<br/>type/description"] --> C["Make the change<br/>with tests and docs"]
  C --> K["Commit<br/>hook checks branch, runs ultracite fix"]
  K --> L["Run the checks<br/>typecheck, lint, test, db:test"]
  L --> PR["Open a PR<br/>CI runs the same checks and more"]
```

## Setup

Follow [Installation](../getting-started/installation.md). In short:

```bash
pnpm install
pnpm supabase:start        # Postgres, Auth, Storage, Mailpit (needs Docker); prints two keys
cp .env.example .env       # paste the publishable and secret keys
pnpm docker:up             # Valkey for rate limiting (optional outside production)
APP_DB_PASSWORD='choose-16-or-more-characters' pnpm db:app-password   # same password in DATABASE_URL
pnpm db:seed               # local admin: admin@example.com / Admin123!
pnpm dev
```

You need Node >= 26.15 and pnpm >= 12.29. `pnpm install` also installs the Husky
hooks (through the `prepare` script).

## Branch names

`.husky/pre-commit` enforces these and rejects the commit otherwise.

The format is `<type>/<description>`:

- The type is one of `feature`, `hotfix`, `bugfix`, `refactor`, `test`, `chore` or
  `docs`.
- The description starts with a letter and uses letters, numbers and hyphens.
- `main` is also allowed.

```
feature/user-avatars
bugfix/fix-login-error
docs/add-deployment-guide
chore/update-docker-compose
```

These are not allowed: `feature/Add_avatars` (underscore), `feature/123-avatars`
(starts with a digit), `fix/login` (unknown type) and `my-branch` (no type).

The hook's pattern is `main|^(feature|...)/...`. The `main` alternative isn't
anchored, so any branch whose name merely **contains** `main` (for example
`domain-fix`) also passes. Don't rely on that.

## What runs on commit

`lint-staged` runs `ultracite fix` on staged files with these extensions: `js`,
`jsx`, `ts`, `tsx`, `json`, `jsonc`, `css`, `scss`, `md` and `mdx`. Fixes are applied
to the staged files automatically. Commits aren't type-checked or tested locally, so
run the checks below yourself.

Biome also formats Markdown, so after writing or editing documentation, run
`pnpm lint:fix` and then `pnpm lint`, which must exit 0.

## Before opening a pull request

```bash
pnpm typecheck && pnpm lint && pnpm deps:check && pnpm test
pnpm db:test         # when you touched supabase/ (needs the stack running)
pnpm build && pnpm test:e2e   # when you touched auth, routing, the proxy or headers
```

`pnpm test:e2e` needs `pnpm build` and the local Supabase stack running, and the auth,
account and admin specs also read codes from Mailpit. CI runs the same checks plus a
build, a Docker image scan and a dependency audit. See [CI/CD](../operations/ci-cd.md).

### Checklist (from the PR template)

- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm deps:check` and `pnpm test` pass (and `pnpm db:test` if
      you touched `supabase/`)
- [ ] New or changed behaviour has tests (unit, or e2e for user flows)
- [ ] New environment variables are in `src/shared/env/*`, `.env.example`, the
      README and `docs/reference/environment-variables.md`
- [ ] Docs in `docs/` are updated if behaviour, configuration or commands changed
- [ ] Schema changes include a migration in `supabase/migrations/` (generated with
      `pnpm db:generate`, or hand-written for policies, grants and functions) and
      pgTAP tests in `supabase/tests/database/`
- [ ] Every new table in schema `app` has RLS enabled, explicit grants and
      policies, and is covered by `001_roles_and_grants.test.sql`
- [ ] No secrets, tokens or personal data in code, logs or fixtures

See [Writing docs](writing-docs.md) for the documentation rules.

## Common changes

| Change                 | What to do                                                                                                                                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Table or column        | Edit the table in `src/server/db/tables/`, run `pnpm db:generate`, commit the SQL **and** `supabase/migrations/meta`. See [Database and migrations](../guides/database-and-migrations.md)             |
| Grants, RLS, functions | Hand-written SQL in a **new** migration file with a later timestamp, never an edit to an old one. Add pgTAP tests in `supabase/tests/database/`                                                       |
| Environment variable   | `src/shared/env/server.ts` (or `client.ts`), `.env.example`, [reference](../reference/environment-variables.md), README if user-facing                                                                |
| New feature            | Follow [Adding a feature](../guides/adding-a-feature.md); `src/features/notification` is the template                                                                                                 |
| New Server Action      | Pick the client from [Server actions](../architecture/server-actions.md), add it to the [catalogue](../reference/server-actions.md)                                                                   |
| Auth setting           | `supabase/config.jsonc` **and** the hosted dashboard ([Deployment](../operations/deployment.md#auth-settings-to-match)). `src/shared/lib/supabase-config.test.ts` checks the parts the app depends on |
| New shadcn component   | `pnpm ui:add <name>`                                                                                                                                                                                  |
| Dependency update      | Change `package.json`, run `pnpm install`, commit `pnpm-lock.yaml`                                                                                                                                    |
| Node or pnpm version   | Update `package.json` `engines`, `Dockerfile` and `.github/workflows/ci.yaml` together                                                                                                                |

One rule is worth repeating: ids that identify the current user always come from
`ctx.user.id` (or `ctx.claims.sub`), never from an action's input.

## Writing commits and pull requests

- Keep to one logical change per pull request.
- Write commit messages with an imperative summary line ("Add notification
  preferences"), then a body explaining why if it isn't obvious.
- In the PR description, answer "what and why" and link the issue.
- Keep unrelated formatting changes out. The formatter runs on staged files, so your
  diff should already be clean.

## Reporting bugs and requesting features

Use the issue templates in `.github/ISSUE_TEMPLATE/`. For security problems, **don't**
open a public issue. Follow [`SECURITY.md`](../../SECURITY.md) instead.

## Troubleshooting the hook

- **"Branch name ... does not match naming convention":** rename the branch with
  `git branch -m <type>/<description>`.
- **The hook doesn't run:** run `pnpm install` (or `pnpm prepare`) to install Husky.
- **`ultracite` modified files after staging:** stage the changes again and commit
  again.

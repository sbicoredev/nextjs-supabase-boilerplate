# Contributing

Thanks for helping out. This page is the short version; the detail is in
[`docs/`](docs/README.md).

## Setup

```bash
pnpm install
pnpm supabase:start       # local Postgres, Auth, Storage, Mailpit (needs Docker)
cp .env.example .env      # add the keys that supabase:start prints
APP_DB_PASSWORD='choose-16-or-more-characters' pnpm db:app-password   # same password in DATABASE_URL
pnpm db:seed
pnpm dev
```

You'll need Node 22.22.2+, 24.15+ or 26+ and pnpm 12.29 (`engines` and `packageManager` in `package.json`).

## Branch names

The pre-commit hook (`.husky/pre-commit`) enforces `<type>/<description>`. The
type is one of `feature`, `hotfix`, `bugfix`, `refactor`, `test`, `chore` or
`docs`. The description starts with a letter and uses letters, numbers and
hyphens, for example `feature/user-avatars`. `main` is also allowed.

## Before you open a PR

```bash
pnpm typecheck && pnpm lint && pnpm deps:check && pnpm test
pnpm db:test              # if you touched supabase/ (needs the stack running)
pnpm test:e2e             # needs `pnpm build` and the stack running
```

A few rules that come up often:

- **Schema changes:** edit the table in `src/server/db/tables/`, run
  `pnpm db:generate`, and commit the generated SQL **and**
  `supabase/migrations/meta`. Policies, grants, functions and triggers are
  hand-written SQL in a new migration file. Never edit an old one.
- **New table in schema `app`:** enable RLS, grant only the columns and
  operations that are needed, add policies, and extend the pgTAP tests in
  `supabase/tests/database/`. `001_roles_and_grants.test.sql` fails when a table
  shows up without being listed.
- **New env vars:** add them to `src/shared/env/server.ts` (or `client.ts`),
  `.env.example`, the README and `docs/reference/environment-variables.md`.
- **New feature:** follow [Adding a feature](docs/guides/adding-a-feature.md).
  `src/features/notification` is a complete example.
- **Ownership:** ids that identify the current user always come from
  `ctx.user.id`, never from an action's input.

## More detail

Start at [`docs/`](docs/README.md). The most useful pages for contributors are
[Development workflow](docs/contributing/development-workflow.md),
[Code conventions](docs/contributing/code-conventions.md) and
[Writing docs](docs/contributing/writing-docs.md). If your change affects
behaviour, configuration or commands, update the docs in the same PR.

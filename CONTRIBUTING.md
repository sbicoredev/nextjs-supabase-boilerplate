# Contributing

## Setup

```bash
pnpm install
pnpm supabase:start       # local Postgres, Auth, Storage, Mailpit (needs Docker)
cp .env.example .env      # add the keys that supabase:start prints
APP_DB_PASSWORD='choose-16-or-more-characters' pnpm db:app-password   # same password in DATABASE_URL
pnpm db:seed
pnpm dev
```

Requires Node >= 26.15 and pnpm >= 12.29 (see `engines` in `package.json`).

## Branch names (enforced by the pre-commit hook)

`<type>/<description>` where type is one of `feature`, `hotfix`, `bugfix`,
`refactor`, `test`, `chore`, `docs`, and the description starts with a letter
and uses letters, numbers and hyphens, e.g. `feature/user-avatars`.
`main` is also allowed. The check lives in `.husky/pre-commit`.

## Before you open a PR

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm db:test              # if you touched supabase/ (needs the stack running)
pnpm test:e2e             # needs `pnpm build` and the stack running
```

- **Schema changes:** edit the feature's `server/db-schema.ts`, run
  `pnpm db:generate`, and commit the generated SQL **and**
  `supabase/migrations/meta`. Policies, grants, functions and triggers are
  hand-written SQL in a new migration file, never edited into an old one.
- **New table in schema `app`:** enable RLS, grant only the columns and
  operations needed, add policies, and extend the pgTAP tests in
  `supabase/tests/database/` (`001_roles_and_grants.test.sql` fails when a
  table appears without being listed).
- **New env vars:** add to `src/shared/env/server.ts` (or `client.ts`),
  `.env.example`, the README and `docs/reference/environment-variables.md`.
- **New feature:** follow [Adding a feature](docs/guides/adding-a-feature.md);
  `src/features/notification` is a complete example.
- Keep user input out of ownership decisions: ids that identify the current
  user always come from `ctx.user.id`, never from an action's input.

## More detail

See [`docs/`](docs/README.md), in particular
[Development workflow](docs/contributing/development-workflow.md),
[Code conventions](docs/contributing/code-conventions.md) and
[Writing docs](docs/contributing/writing-docs.md). Update the docs in the same PR
when you change behaviour, configuration or commands.

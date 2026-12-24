## What and why

<!-- What does this change, and why? Link the issue if there is one. -->

## Checklist

- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm deps:check` and `pnpm test` pass (and `pnpm db:test` if you touched `supabase/`)
- [ ] New or changed behaviour has tests (unit, or e2e for user flows)
- [ ] New env vars are in `src/shared/env/*`, `.env.example`, the README and `docs/reference/environment-variables.md`
- [ ] Docs in `docs/` are updated if behaviour, config or commands changed
- [ ] Schema changes include a migration in `supabase/migrations/` (generated with `pnpm db:generate`, or hand-written for policies, grants and functions) and pgTAP tests in `supabase/tests/database/`
- [ ] Every new table in schema `app` has RLS enabled, explicit grants and policies, and is covered by `001_roles_and_grants.test.sql`
- [ ] No secrets, tokens or personal data in code, logs or fixtures

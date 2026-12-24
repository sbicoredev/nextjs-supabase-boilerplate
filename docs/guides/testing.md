# Testing

There are three layers: fast unit tests with Vitest, database tests with pgTAP,
and browser end-to-end tests with Playwright.

```mermaid
flowchart LR
  U["Unit tests (Vitest)<br/>schemas, pure logic,<br/>rate-limit and IP rules"] --> D["Database tests (pgTAP)<br/>grants, RLS, functions,<br/>storage policies, triggers"] --> E["End-to-end (Playwright)<br/>real sign-up, account<br/>and admin flows"]
```

```bash
pnpm test              # Vitest, single run
pnpm test:watch        # Vitest, watch mode
pnpm test:coverage     # Vitest with a v8 coverage report (text, lcov, html)
pnpm db:test           # pgTAP against the local Supabase database
pnpm test:e2e          # Playwright
```

## Unit tests (Vitest)

Configuration is in `vitest.config.mts`.

- The environment is `jsdom` with globals enabled. The setup file
  `vitest.setup.ts` registers the `@testing-library/jest-dom` matchers, runs
  Testing Library `cleanup` after each test, and stubs `useRouter` and
  `document.elementFromPoint`, which jsdom can't provide.
- Test files sit next to the code: `*.test.ts` or `*.test.tsx`.
- Path aliases mirror `tsconfig.json`. **If you add an alias to one, add it to the
  other.** Vitest doesn't read tsconfig paths.
- `server-only` is aliased to `vitest.server-only.ts`, so server modules can be
  imported in tests.
- The placeholder environment is `SKIP_ENV_VALIDATION=1`, `NEXT_PUBLIC_APP_URL` and
  `NEXT_PUBLIC_APP_NAME`. Validation is skipped, so schema defaults don't apply.
  Pass the values a test needs explicitly.
- `e2e/` is excluded, because Playwright specs would otherwise match Vitest's
  default `*.spec.ts` glob.
- Coverage includes `src/**/*.{ts,tsx}` and excludes type declarations, the shadcn
  primitives (`src/shared/components/ui`), `src/shared/env`, `src/proxy.ts` and
  `src/instrumentation.ts`.
- `pnpm test:coverage` (what CI runs) fails below `coverage.thresholds`. Raise the
  thresholds as you add tests.

### What is tested today

| Area                   | Files                                                                                                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Validation schemas     | `src/features/auth/schemas.test.ts`, `src/features/notification/schemas.test.ts`, `src/features/settings/schemas/profile-schema.test.ts`, `src/shared/lib/validators/common.test.ts` |
| Rate limiting          | `src/server/rate-limit/check.test.ts` (fail mode, timeout), `request-kind.test.ts` (classifier only; see [router prefetches](../architecture/rate-limiting.md))                      |
| Client IP resolution   | `src/server/resolve-client-ip.test.ts`                                                                                                                                               |
| Database TLS           | `src/server/db/ssl.test.ts`                                                                                                                                                          |
| Avatar type detection  | `src/server/storage/image-type.test.ts` (magic bytes, SVG rejected)                                                                                                                  |
| Supabase configuration | `src/shared/lib/supabase-config.test.ts` (`app` and `private` not exposed, code settings, timebox equals the database limit)                                                         |
| Open-redirect defence  | `src/shared/utils/safe-redirect.test.ts`                                                                                                                                             |
| Utilities              | `debounce`, `throttle`, `string` tests                                                                                                                                               |
| Metadata routes        | `src/app/metadata-routes.test.ts` (sitemap, robots, manifest)                                                                                                                        |
| Authorization          | `src/features/action-authorization.test.ts` (every Server Action against anonymous and non-admin callers)                                                                            |
| Forms                  | sign-in, sign-up, verify-email, password and email-change `*.test.tsx`                                                                                                               |
| Mutation feedback      | `src/features/settings/hooks/mutation-feedback.test.tsx` (no success toast on failure)                                                                                               |
| Action logging         | `src/server/actions/middleware/logger.test.ts`                                                                                                                                       |
| Repository rules       | `scripts/dependency-rules.test.ts`, `scripts/husky-branch-regex.test.ts`                                                                                                             |

### Patterns

**Schemas.** Test valid input, the failure message of each rule, and the absence of
fields that must never be accepted (such as `userId` or `role`). See
`src/features/settings/schemas/profile-schema.test.ts`.

**Modules with side effects.** Mock collaborators with `vi.mock`, then import the
module under test dynamically so the mock applies:

```ts
const reportError = vi.fn();
vi.mock("~/lib/error-reporter", () => ({ reportError }));

const { checkRateLimit } = await import("./check");
```

**Pure logic first.** `resolve-client-ip.ts`, `request-kind.ts` and `image-type.ts`
have no Next.js or environment imports, precisely so they can be tested without
mocks. Prefer extracting logic into pure functions.

**Authorization.** The action test mocks the services and checks that none is
called for the wrong caller. It checks the TypeScript layer only; pgTAP proves
that the database refuses too.

**Forms.** See [Forms](forms.md#testing-a-form).

**What unit tests don't cover.** Services and repositories need a
database, and the proxy and the limiters themselves need Redis. Cover database
behaviour with pgTAP and user flows with Playwright.

## Database tests (pgTAP)

The tests live in `supabase/tests/database/*.test.sql` and run with `pnpm db:test`
(`supabase test db`) against the local stack. Each file is a transaction that rolls
back, and it impersonates users with `set_config('request.jwt.claims', ...)` and
`set role authenticated`, the same mechanism as `withRls`.

| File                   | Covers                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| `001_roles_and_grants` | `app_server` attributes and lack of privileges, grants, column grants, `private` ACLs, RLS on every table |
| `002_profiles_rls`     | who reads which profile, own-row updates, role escalation attempts                                        |
| `003_admin_functions`  | `private.admin_*`: non-admins, self-targeting, side effects                                               |
| `004_sessions`         | revoked, banned, timed-out and expired sessions, listing and revoking                                     |
| `005_notifications`    | notification and preference isolation, no insert for users                                                |
| `006_storage_avatars`  | bucket settings and `storage.objects` policies                                                            |
| `007_auth_triggers`    | profile creation and mirroring, role in metadata ignored, welcome failure tolerated                       |

When a table, column grant or function changes, change the tests in the same pull
request. `001` fails when a table appears in `app` that it doesn't list.

Policies on `storage.objects` and triggers on `auth.users` depend on how the hosted
project is set up, so see
[Deployment](../operations/deployment.md#check-on-a-hosted-project) for what only a
hosted project can confirm.

Two things to know when adding tests: `auth.sessions.created_at` has no default, so
set it (a NULL reads as an expired session), and Storage refuses a direct `delete`
unless `storage.allow_delete_query` is set.

## Integration tests (database layer and rate limiting)

Two Vitest files run the real code against real services. They are **skipped** by a
plain `pnpm test` (no database or Redis there) and run when their variables are set:

| File                                                   | Needs                                     | Proves                                                                                                                                                            |
| ------------------------------------------------------ | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/server/db/db.integration.test.ts`                 | the local Supabase stack, migrated        | `withRls`, the `rpc` wrappers and the profiles repository match the SQL: function names, argument order, result columns, RLS, session expiry, the admin guards    |
| `src/server/rate-limit/rate-limit.integration.test.ts` | Valkey + the REST shim (`pnpm docker:up`) | the sliding window, 429 headers, per-policy and per-key isolation, OTP reset, and fail open (page) versus fail closed (everything else) when Redis is unreachable |

```bash
pnpm supabase:start && pnpm docker:up
export TEST_DATABASE_ADMIN_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
export TEST_DATABASE_URL=postgresql://app_server:<password>@127.0.0.1:54322/postgres   # after pnpm db:app-password
export TEST_UPSTASH_REST_URL=http://127.0.0.1:8079
export TEST_UPSTASH_REST_TOKEN=local-dev-token-not-for-production
pnpm test:integration   # every *.integration.test.ts file
```

The database test creates three users `*@integration.test` and removes them again.
CI runs both in the `database-and-e2e` job.

## End-to-end tests (Playwright)

Configuration is in `playwright.config.ts`, and the specs live in `e2e/`.

Prerequisites:

```bash
pnpm supabase:start     # Postgres, Auth, Storage, Mailpit
cp .env.example .env    # keys from `supabase start`; app_server password set (see Installation)
pnpm build              # the config starts `pnpm start`, which serves the build
pnpm exec playwright install chromium   # once
pnpm test:e2e
```

How it behaves:

- It starts `pnpm start` and waits for `/api/health`. Outside CI it reuses a server
  that's already listening on the base URL (for example `pnpm dev`).
- Set `E2E_BASE_URL` to test an already running instance, and no server is started.
- It uses Chromium only by default (extra browsers are commented out in the config).
- Each test gets 50 s. Files run in parallel; in CI there are two retries and one
  worker, a trace on the first retry, and an HTML report in `playwright-report/`.
- The helpers need `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `DIRECT_URL` from
  `.env` (they create users through the Auth admin API and promote admins with
  SQL), plus `MAILPIT_URL` (default `http://127.0.0.1:54324`) to read codes.
- Keep rate limiting off (`RATE_LIMIT_ENABLED=false`) unless you run Redis.

### Existing specs

| Spec                  | Needs                       | Covers                                                                                                                                                                                                |
| --------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `e2e/smoke.spec.ts`   | app and database            | health, anonymous redirect with the full `callback-url`, admin page protection, custom 404, security headers, sitemap and robots                                                                      |
| `e2e/auth.spec.ts`    | the real stack (Auth, mail) | sign up, verify with the emailed code, httpOnly cookies, sign out, forgot and reset password, old password rejected                                                                                   |
| `e2e/account.spec.ts` | the real stack              | profile rename, private avatar (other users and anonymous get 404, a disguised script is refused), password change ends other sessions, session revoke, email change with two codes, account deletion |
| `e2e/admin.spec.ts`   | the real stack              | admin pages are 404 for users; a ban ends the user's session at once                                                                                                                                  |

`e2e/helpers/mailpit.ts` exposes `getLatestOtpFor(email, subject)`. It polls
Mailpit's API for the newest message with that subject and pulls the 6-digit code
out of the HTML, so it only works against Mailpit. `e2e/helpers/users.ts` creates
confirmed users directly (`createUser`), waits for hydration (`open`) and signs in
(`signIn`).

### Writing an e2e test

- Use unique data (`uniqueEmail("tag")`).
- Create users with `createUser`. Sign up through the UI only when sign-up is what
  you're testing.
- Prefer stable selectors (`input[name="email"]`, `data-slot`, roles) over text that
  might get reworded.
- Open pages with `open(page, url)`, which waits for the network to go idle. Text
  typed before React hydrates is thrown away.
- Wait for state with `expect(...).toHaveURL` or visibility assertions rather than
  fixed sleeps.

## Continuous integration

CI runs typecheck, lint, the dependency rules and unit tests with coverage in
`quality`. Then `database-and-e2e` starts
the Supabase CLI stack and runs pgTAP and the whole Playwright suite. See
[CI/CD](../operations/ci-cd.md).

## Before you push

```bash
pnpm typecheck && pnpm lint && pnpm deps:check && pnpm test
pnpm db:test         # when you touched supabase/
```

Run `pnpm test:e2e` too when you touch auth, routing, the proxy or headers.

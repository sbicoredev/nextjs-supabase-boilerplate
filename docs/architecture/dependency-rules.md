# Dependency rules

The code is layered, and imports only go down:

```
app  →  widgets  →  features  →  server  →  shared
```

| Layer       | What it is                                                                                  | May import                              |
| ----------- | ------------------------------------------------------------------------------------------- | --------------------------------------- |
| `app/`      | Routes, layouts, route handlers. Composition only.                                          | everything                              |
| `widgets/`  | Page shell that combines features (dashboard sidebar, site header and footer).              | features (public index), server, shared |
| `features/` | Vertical slices: actions, services, hooks, components for one area.                         | server, shared; other features by index |
| `server/`   | Infrastructure: database, auth session, Supabase clients, rate limiting, storage, API glue. | shared                                  |
| `shared/`   | Constants, domain types, env, utilities, UI primitives, form components.                    | itself                                  |

Two more rules:

- **A feature reaches another feature only through its `index.ts`** (client-safe
  exports). If you need its server code, the thing you need belongs lower (a table
  in `server/db/tables`, a repository in `server/db/repositories`), or the UI that
  uses both belongs in a widget or a page.
- **`createAdminClient` (`server/supabase/admin-client.ts`) bypasses RLS.** Only
  `admin-service.ts`, `profile-service.ts` and `server/storage/avatars.ts` may import it.

They are enforced, not just documented: `biome.json` has `noRestrictedImports`
overrides per layer, so `pnpm lint` fails on a violation. `noProcessEnv` forbids
`process.env` outside the env module, scripts, tests and config files (read
`serverEnv`/`clientEnv` instead).

## Values that must agree

Constants used by more than one place live in `src/shared/constants/limits.ts`
(avatar size, name and password lengths, OTP length). Values that exist outside
TypeScript (the Storage bucket limit in SQL, `supabase/config.jsonc`,
`next.config.ts`'s body limit, the session lifetime) are checked against them in
`src/shared/lib/supabase-config.test.ts`, so a change in one place fails a test
instead of drifting.

## Conventions that remove boilerplate

- **Forms:** `useAppForm` (`~/components/form/use-app-form`) with `TextField`,
  `OtpField`, `SubmitButton` and `FormError`. On submit, call
  `applyActionResult(await mutateAsync(value), formApi)`.
- **Calling a Server Action:** `useServerAction`, see
  [Server Actions](server-actions.md#calling-actions-from-the-client).
- **Reading data in the browser:** a `GET` route built with `apiRoute()` and
  `fetchJson`, not a Server Action.
- **Rate limits:** a row in `POLICIES`, see [Rate limiting](rate-limiting.md).
- **Why three `<html>` roots:** see the comment in `src/app/layout.tsx`.

# Server actions

Every mutation goes through [next-safe-action](https://next-safe-action.dev). The
shared clients live in `src/server/actions/client.ts`, and choosing the right one
is how an action gets logging, rate limiting and access control.

## Client hierarchy

Each client builds on the one above it and adds one more guarantee.

```mermaid
flowchart TD
  P["publicAction<br/>logging and error handling (base)"]
  P --> RP["rateLimitedPublicAction<br/>+ general rate limit, keyed by client IP"]
  P --> AR["authRoutesActionClient<br/>+ stricter auth-route limit, keyed by client IP"]
  P --> A["authenticatedAction<br/>+ requires a valid session"]
  A --> RA["rateLimitedAuthenticatedAction<br/>+ per-user limit, keyed by user and action name"]
  RA --> AD["adminAction<br/>+ requires role admin"]
```

| Client                           | Use for                                                              | Context added                           |
| -------------------------------- | -------------------------------------------------------------------- | --------------------------------------- |
| `publicAction`                   | rare public actions that need no limit (**no rate limit by itself**) | none                                    |
| `rateLimitedPublicAction`        | public actions (contact form, newsletter)                            | none                                    |
| `authRoutesActionClient`         | sign-in, sign-up, OTP, password reset                                | none                                    |
| `authenticatedAction`            | signed-in actions that need no limit (**no rate limit by itself**)   | `ctx.user`, `ctx.session`, `ctx.claims` |
| `rateLimitedAuthenticatedAction` | the default for signed-in actions                                    | same                                    |
| `adminAction`                    | admin-only actions                                                   | same, plus `ctx.isAdmin`                |

`ctx.user` is an `AuthUser` (`id`, `name`, `email`, `image`, `role`, `banned`)
built from the profile row. `ctx.claims` are the verified JWT claims. Pass them to
`withRls(ctx.claims, ...)` so the query runs as that user. Both come from
`getCurrentSession()`, which has already confirmed the session is alive.

## Writing an action

```ts
"use server";

import { rateLimitedAuthenticatedAction } from "~/server/actions/client";

import { notificationIdSchema } from "../schemas";
import { deleteNotification } from "../server/notification-service";

export const deleteNotificationAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "deleteNotificationAction" })
  .inputSchema(notificationIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    await deleteNotification(ctx.claims, parsedInput.id);
  });
```

The rules:

- **`metadata({ actionName })` is required.** The metadata schema demands it. The
  name shows up in logs and is the rate-limit identifier for per-user limits.
- **No `userId` in the schema.** Use `ctx.user.id`. The database enforces
  ownership too (RLS), but don't lean on that alone.
- **`adminAction` isn't the only admin check.** The `private.admin_*` functions
  check the role again in the database and refuse to act on the caller's own
  account.
- **Keep actions thin.** Validate, authorize, then call a service function.
- **Hooks import actions directly** from `actions/<name>-action.ts`. Those files
  start with `"use server"`.

## Error handling

`handleServerError` in `client.ts` decides what the user sees.

```mermaid
flowchart TD
  T["Error thrown in an action"] --> Q{"What kind?"}
  Q -->|"Supabase AuthError, known code"| K["Fixed message from auth-error-message.ts"]
  Q -->|"ActionError"| M["Its own message"]
  Q -->|"AuthError with an unknown code,<br/>or anything else"| I["Internal server error.<br/>Reported with reportError"]
```

| Thrown error                           | User sees                                    | Reported?              |
| -------------------------------------- | -------------------------------------------- | ---------------------- |
| Supabase `AuthError` with a known code | a fixed message from `auth-error-message.ts` | no                     |
| Supabase `AuthError`, unknown code     | `Internal server error.`                     | yes                    |
| `ActionError`                          | its message                                  | no                     |
| anything else                          | `Internal server error.`                     | yes, via `reportError` |

Use `ActionError` (`src/server/actions/action-error.ts`) for expected failures
that are safe to show: not found, forbidden, rate limited, unauthorized. Without
it, those would be masked as internal errors and clutter your error logs.

Validation errors use the `flattened` shape (`fieldErrors` and `formErrors`).

Error strings live in `src/shared/constants/error-message.ts`.

## Rate limiting in actions

- `authRoutesActionClient` and `rateLimitedPublicAction` look up the client IP
  (`getIP()`) and check the auth or general limiter.
- `rateLimitedAuthenticatedAction` builds a per-user limiter and uses the action
  name as the identifier, so each action gets its own bucket per user.
- Both throw `ActionError("Too many requests. Please try again later.")` when the
  limit is hit **or when the rate-limit backend is unavailable** (fail closed).
- Everything is skipped when `RATE_LIMIT_ENABLED` is false.

See [Rate limiting](rate-limiting.md).

## Logging

`loggerMiddleware` runs on every action and writes one JSON line:

```json
{
  "level": "info",
  "scope": "action",
  "action": "deleteNotificationAction",
  "durationMs": 12,
  "ok": true
}
```

A redirect counts as `ok: true`, so a successful sign-in isn't logged as a
failure.

Inputs and results are left out on purpose, because they contain passwords, OTP
codes and email addresses.

## Calling actions from the client

Client components don't call actions directly in event handlers. They use
`useServerAction` (`src/shared/hooks/use-server-action.ts`), a thin wrapper over
TanStack Query's `useMutation`. next-safe-action returns
`{ data, serverError, validationErrors }` instead of throwing, so a failed action
still looks like a successful mutation. The wrapper settles that once:

- a result with `serverError` or `validationErrors` is a failure: no success toast,
  no invalidation, no refresh. It is toasted unless the hook passes
  `toastErrors: false` (forms show it inline instead);
- `successMessage`, `invalidate` (query keys from `QUERY_KEYS`), `refresh` and
  `onSuccess` run only after a real success;
- `mutateAsync` still resolves with the full, typed result, so a form can pass it
  to `applyActionResult(result, formApi)` (`src/shared/utils/form.ts`) to show field
  and form errors.

```ts
export const useRevokeSession = () =>
  useServerAction(revokeSessionAction, {
    successMessage: "Session terminated.",
    invalidate: [QUERY_KEYS.sessions],
  });
```

Reads do not go through actions; they are `GET` endpoints fetched with
`fetchJson` (see `use-notifications.ts`). The global handler in
`src/shared/lib/query-client.ts` ignores Next.js redirect errors and honours
`meta: { skipGlobalHandler: true }` for background polling.

## Redirects inside actions

Auth actions call `redirect()` after success. Any target that came from the user
must go through `getSafeRedirectPath(candidate, fallback)`
(`src/shared/utils/safe-redirect.ts`). It accepts only same-origin relative paths
and rejects absolute URLs, `//host`, backslash tricks and encoded variants.

## Catalogue

Every action, with its client and schema, is listed in the
[Server actions catalogue](../reference/server-actions.md).

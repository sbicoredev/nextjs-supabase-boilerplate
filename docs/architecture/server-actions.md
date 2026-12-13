# Server actions

Every mutation goes through [next-safe-action](https://next-safe-action.dev).
The shared clients live in `src/server/actions/client.ts`. Choosing the right
client is how an action gets logging, rate limiting and access control.

## Client hierarchy

```
publicAction                       logging + error handling (base)
  rateLimitedPublicAction          + general rate limit, keyed by client IP
  authRoutesActionClient           + stricter auth-route limit, keyed by client IP
  authenticatedAction              + requires a valid session
    rateLimitedAuthenticatedAction + per-user rate limit, keyed by user and action name
      adminAction                  + requires role === "admin"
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
built from the profile row. `ctx.claims` are the verified JWT claims; pass them
to `withRls(ctx.claims, ...)` so the query runs as that user. They come from
`getCurrentSession()`, which already confirmed the session is alive.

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

Rules:

- **`metadata({ actionName })` is required.** The metadata schema demands it. The
  name appears in logs and is the rate-limit identifier for per-user limits.
- **No `userId` in the schema.** Use `ctx.user.id`. The database enforces it
  too (RLS), but do not rely on that alone.
- **`adminAction` is not the only admin check.** The `private.admin_*`
  functions re-check the role in the database and refuse the caller's own
  account.
- **Keep actions thin.** Validate, authorise, then call a service function.
- **Hooks import actions directly** from `actions/<name>-action.ts`; the files
  start with `"use server"`.

## Error handling

`handleServerError` in `client.ts` decides what the user sees:

| Thrown error                           | User sees                                    | Reported?              |
| -------------------------------------- | -------------------------------------------- | ---------------------- |
| Supabase `AuthError` with a known code | a fixed message from `auth-error-message.ts` | no                     |
| Supabase `AuthError`, unknown code     | `Internal server error.`                     | yes                    |
| `ActionError`                          | its message                                  | no                     |
| anything else                          | `Internal server error.`                     | yes, via `reportError` |

Use `ActionError` (`src/server/actions/action-error.ts`) for expected,
user-safe failures: not found, forbidden, rate limited, unauthorized. Without it
those would be masked as internal errors and pollute the error logs.

Validation errors use the `flattened` shape (`fieldErrors` and `formErrors`).

Error strings live in `src/shared/constants/error-message.ts`.

## Rate limiting in actions

- `authRoutesActionClient` and `rateLimitedPublicAction` look up the client IP
  (`getIP()`) and check the auth or general limiter.
- `rateLimitedAuthenticatedAction` builds a per-user limiter and uses the
  action name as the identifier, so each action has its own bucket per user.
- Both throw `ActionError("Too many requests. Please try again later.")` when
  the limit is hit **or when the rate-limit backend is unavailable** (fail
  closed).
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

Inputs and results are deliberately not logged: they contain passwords, OTP codes
and email addresses.

## Calling actions from the client

Client components do not call actions directly in event handlers. They wrap them
in TanStack Query hooks under `features/<name>/hooks/`. Because next-safe-action
returns `{ data, serverError, validationErrors }` instead of throwing, hooks turn
`serverError` into a thrown `Error` so TanStack Query's global handler shows a
toast:

```ts
const result = await listNotificationsAction();
if (result?.serverError) {
  throw new Error(result.serverError);
}
return result?.data ?? EMPTY;
```

See `src/features/notification/hooks/use-notifications.ts`. The global handler
in `src/shared/lib/query-client.ts` ignores Next.js redirect errors and honours
`meta: { skipGlobalHandler: true }` for background polling.

## Redirects inside actions

Auth actions call `redirect()` after success. Any user-supplied target must go
through `getSafeRedirectPath(candidate, fallback)`
(`src/shared/utils/safe-redirect.ts`), which accepts only same-origin relative
paths and rejects absolute URLs, `//host`, backslash tricks and encoded variants.

## Catalogue

Every action with its client and schema is listed in
[Server actions catalogue](../reference/server-actions.md).

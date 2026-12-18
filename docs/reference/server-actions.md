# Server actions catalogue

Every server action in the template, with the client it's built on and the Zod schema
that validates its input. For how the clients behave, read
[Server actions](../architecture/server-actions.md).

The client column uses these names:

- **auth-routes** is `authRoutesActionClient`: logging, then the auth limiter keyed by
  client IP. No session needed.
- **user** is `rateLimitedAuthenticatedAction`: a verified session that's still alive
  in the database, then a per-user, per-action limit.
- **admin** is `adminAction`: everything **user** does, plus `role === "admin"`. The
  database checks the role again in `private.admin_*`.

## Authentication (`src/features/auth/actions/auth-action.ts`)

| Action                          | Client      | Input                               | Behaviour                                                                                                                                                                                                       |
| ------------------------------- | ----------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `signInWithPasswordAction`      | auth-routes | `signInSchema` + bound `redirectTo` | Signs in and records the device. If the address isn't verified yet, sends a code, sets the `sign-up-email` cookie and redirects to `/verify-email`. Otherwise redirects to a safe target (default `/dashboard`) |
| `signUpWithPasswordAction`      | auth-routes | `signUpSchema`                      | Throws "Sign-up is currently disabled." when `authConfig.enableSignUp` is false. Creates the user, sets the `sign-up-email` cookie, redirects to `/verify-email`                                                |
| `verifyEmailOtpAction`          | auth-routes | `verifyEmailSchema`                 | Checks the per-address code limit, verifies the emailed code (which signs the user in), clears the limit, redirects to `/dashboard`                                                                             |
| `sendVerificationOtpAction`     | auth-routes | `sendVerificationOtpSchema`         | Resends the sign-up code. Supabase answers the same way for unknown addresses                                                                                                                                   |
| `requestPasswordResetOtpAction` | auth-routes | `forgotPasswordSchema`              | Sends a reset code, sets the `email-otp` cookie, redirects to `/reset-password`. An error from Supabase is reported, never shown, so the answer doesn't reveal accounts                                         |
| `resetPasswordAction`           | auth-routes | `resetPasswordSchema`               | Checks the per-address code limit, verifies the code, sets the password, then ends **every** session (only the temporary one if setting the password failed). Redirects to `/signin`                            |
| `signOutAction`                 | auth-routes | none                                | Ends this browser's session only (`scope: "local"`)                                                                                                                                                             |
| `oauthSignInAction`             | auth-routes | `{ provider, redirectTo? }`         | Throws unless the provider is in `AUTH_OAUTH_PROVIDERS`. Redirects the browser to the provider (PKCE). `redirectTo` goes through `getSafeRedirectPath`                                                          |

## Settings (`src/features/settings/actions`)

| Action                      | Client | Input                        | Behaviour                                                                                                                                                                                                  |
| --------------------------- | ------ | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `updateProfileAction`       | user   | `updateProfileSchema`        | Changes the name, under RLS (the grant allows only `name`, avatar columns and `updated_at`)                                                                                                                |
| `uploadAvatarAction`        | user   | `FormData` with field `file` | Rejects files over 2 MiB and anything whose first bytes are not PNG, JPEG or WebP. Stores it in the private bucket under `<user id>/<random>.<ext>`, points the profile at it, deletes the previous object |
| `removeAvatarAction`        | user   | none                         | Clears the profile picture and deletes the object                                                                                                                                                          |
| `changePasswordAction`      | user   | `updatePasswordSchema`       | Re-checks the current password (limited to 5 guesses per 15 minutes per user), sets the new one, then ends all other sessions                                                                              |
| `deleteAccountAction`       | user   | `deleteAccountSchema`        | With a password on the account: the password is required and re-checked (same guess limit). Without one (OAuth only): the sign-in must be less than 24 hours old. Deletes the avatars, then the user       |
| `requestEmailChangeAction`  | user   | `requestEmailChangeSchema`   | Asks Supabase to change the address. It sends one code to the current address and one to the new address, and changes nothing until both are confirmed                                                     |
| `confirmEmailCodeAction`    | user   | `confirmEmailCodeSchema`     | Confirms one of the two codes (`address: "current"` or `"new"`). The current address is read from the session, never from the input. Uses the per-address code limit                                       |
| `listSessionsAction`        | user   | none                         | The caller's live sessions (id, user agent, IP, created) from `private.list_my_sessions()`                                                                                                                 |
| `revokeSessionAction`       | user   | `sessionIdSchema`            | Deletes one session by id; the function only deletes the caller's own                                                                                                                                      |
| `revokeOtherSessionsAction` | user   | none                         | Ends every session except this one                                                                                                                                                                         |

## Notifications (`src/features/notification/actions/notification-action.ts`)

| Action                           | Client | Input                     | Behaviour                                                                             |
| -------------------------------- | ------ | ------------------------- | ------------------------------------------------------------------------------------- |
| `listNotificationsAction`        | user   | none                      | Latest 50 notifications and the total unread count                                    |
| `markNotificationReadAction`     | user   | `notificationIdSchema`    | Marks one read; "Notification not found." when it's not the caller's or doesn't exist |
| `markAllNotificationsReadAction` | user   | none                      | Marks all unread as read                                                              |
| `deleteNotificationAction`       | user   | `notificationIdSchema`    | Deletes one; same "not found" rule                                                    |
| `updatePreferencesAction`        | user   | `updatePreferencesSchema` | Upserts preferences, revalidates the settings page, returns the stored preferences    |

There's deliberately **no** client-facing action to create a notification. Create them
from server code with `createNotification(userId, { title, body, actions })`
(`src/features/notification/server/notification-service.ts`). The database function it
calls is executable by `app_server` only. Each action `href` must be a path on this
site, or `createNotification` throws.

## Admin (`src/features/admin/actions/admin-action.ts`)

Every admin action also refuses to target the caller's own account, in the action and
again in `private.assert_admin_target`.

| Action                     | Client | Input           | Behaviour                                                                                                                                                     |
| -------------------------- | ------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setUserRoleAction`        | admin  | `setRoleSchema` | Sets `admin` or `user` in `app.profiles` through `private.admin_set_role`                                                                                     |
| `banUserAction`            | admin  | `banUserSchema` | Stores the reason (this call also authorizes the admin), bans through the Auth admin API for the given days or permanently, then ends all the user's sessions |
| `unbanUserAction`          | admin  | `userIdSchema`  | Clears the reason, then lifts the ban in Auth                                                                                                                 |
| `removeUserAction`         | admin  | `userIdSchema`  | Authorizes in the database, deletes the user's avatars, deletes the user through the Auth admin API. Profile and notifications cascade                        |
| `revokeUserSessionsAction` | admin  | `userIdSchema`  | Deletes all of a user's sessions                                                                                                                              |

## Schemas

| Schema                      | Fields                                                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `signInSchema`              | `email`, `password`, `rememberMe?` (accepted but not used anywhere)                                          |
| `signUpSchema`              | `name` (trimmed, 3 to 30 characters), `email`, `password`, `confirmPassword`                                 |
| `verifyEmailSchema`         | `email`, `otp` (exactly six digits)                                                                          |
| `sendVerificationOtpSchema` | `email`                                                                                                      |
| `forgotPasswordSchema`      | `email`                                                                                                      |
| `resetPasswordSchema`       | `email`, `otp` (six digits), `password`, `confirmPassword`                                                   |
| OAuth input                 | `provider` (`google` or `github`), `redirectTo?` (at most 2000 characters)                                   |
| `updateProfileSchema`       | `name` (trimmed, 2 to 30 characters)                                                                         |
| `updatePasswordSchema`      | `currentPassword` (1 to 128 characters, no strength rules), `newPassword`, `confirmPassword`                 |
| `deleteAccountSchema`       | `password?` (at most 128)                                                                                    |
| `requestEmailChangeSchema`  | `newEmail`                                                                                                   |
| `confirmEmailCodeSchema`    | `newEmail`, `otp` (six digits), `address` (`current` or `new`)                                               |
| `sessionIdSchema`           | `sessionId` (UUID)                                                                                           |
| `notificationIdSchema`      | `id` (UUID)                                                                                                  |
| `updatePreferencesSchema`   | `type` (`all`, `mentions`, `none`), `mobile`, `communicationEmails`, `socialEmails`, `marketingEmails`       |
| `userIdSchema`              | `userId` (UUID)                                                                                              |
| `setRoleSchema`             | `userId` (UUID), `role` (`admin` or `user`)                                                                  |
| `banUserSchema`             | `userId` (UUID), `reason?` (trimmed, at most 200), `days?` (integer 1 to 365; leave out for a permanent ban) |

Password rules apply wherever a password is chosen or checked at sign-in
(`passwordValidator` in `src/shared/lib/validators/common.ts`): 8 to 30 characters,
with a lowercase letter, an uppercase letter and a digit. The upper limit of 30 also
applies at sign-in, so a longer password can neither be set nor used. See
[Security](../operations/security.md#known-limits). Email addresses use Zod's email
validator.

No schema has a field for the current user's id or role. Those come from `ctx.user`
and `ctx.claims`.

## Result shape

Actions return next-safe-action's result object:

```ts
{
  data?: ...,
  serverError?: string,                       // a fixed Auth message, an ActionError message, or "Internal server error."
  validationErrors?: { formErrors: string[], fieldErrors: Record<string, string[]> },
}
```

Actions that call `redirect()` don't return on success.

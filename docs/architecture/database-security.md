# Database security

The database is the authority on who may read or change what. The TypeScript
checks are a second layer, not the only one.

## Roles

| Role            | Used by                                           | Can do                                                                                                                                    |
| --------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `app_server`    | The Next.js server (login role in `DATABASE_URL`) | Nothing on its own: `NOINHERIT`, no `BYPASSRLS`, no table privileges. May `set role authenticated`, and run `private.create_notification` |
| `authenticated` | `app_server` inside a transaction                 | What the grants and policies below allow, for the user in the JWT claims                                                                  |
| `anon`          | Supabase Data API                                 | Nothing in schemas `app` or `private`                                                                                                     |
| `postgres`      | Migrations and the scripts that use `DIRECT_URL`  | Owner; never used by the running app                                                                                                      |

`withRls(claims, run)` opens a transaction, then runs
`set_config('request.jwt.claims', <claims>, true)` and
`set_config('role', 'authenticated', true)`. Both are transaction-local, so they
also work behind a transaction-mode pooler. A query that forgets to switch role
fails with "permission denied" instead of returning rows.

## Schemas

- `app`: the tables (`profiles`, `session_devices`, `notifications`,
  `notification_preferences`). See [Database schema](../reference/database-schema.md).
- `private`: `SECURITY DEFINER` functions. `EXECUTE` is revoked from `PUBLIC` and
  granted per role; every function pins `search_path = ''`.

Neither schema is in `api.schemas` in `supabase/config.jsonc` (only `public` and
`graphql_public`), so REST and GraphQL cannot reach them. Since 30 October 2026
Supabase also no longer grants Data API access to new tables automatically.
`config.jsonc` must never list `app` or `private`; a unit test checks this.

## Roles live in the database

`app.profiles.role` is `'admin'` or `'user'`, checked by a constraint. It is
never read from `user_metadata`, which users can write themselves. The sign-up
trigger ignores any role in the metadata.

## Grants

- `authenticated` may `select` on `profiles`, and `update (name, avatar_path,
  avatar_url, updated_at)` only. It cannot write `role`, `email`,
  `banned_until` or `ban_reason`, and cannot insert or delete profiles.
- Notifications: `select`, `delete`, and `update (status)`. No insert.
- Preferences: `select`, `insert`, `update`.
- `session_devices`: no grants at all; functions only.
- Constraints add depth: an avatar path must start with the user's own id, an
  avatar URL must be `https`, names are at most 100 characters.

## Row Level Security

Every table has RLS enabled. Every policy begins with
`private.current_session_is_active()` and then restricts rows to
`auth.uid()` (admins may also read all profiles). `session_devices` has no
policy, so only the `private` functions touch it.

## The private functions

| Function                                                          | Callable by            | Purpose                                                                   |
| ----------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------- |
| `current_session_is_active()`                                     | authenticated          | The gate used by every policy                                             |
| `is_admin()`                                                      | authenticated          | Active session and `role = 'admin'`                                       |
| `assert_admin_target(uuid)`                                       | authenticated          | Raises unless the caller is an admin and the target is **not** the caller |
| `admin_set_role`, `admin_set_ban_reason`, `admin_revoke_sessions` | authenticated          | Admin operations; each starts with `assert_admin_target`                  |
| `list_my_sessions()`, `revoke_my_session(uuid)`                   | authenticated          | The caller's own sessions                                                 |
| `record_session_device(text, text)`                               | authenticated          | Upsert device info; purges the caller's expired sessions                  |
| `expire_current_session()`                                        | authenticated          | Deletes the caller's own session if it is past the lifetime               |
| `create_notification(...)`                                        | `app_server` only      | Server-side notification creation                                         |
| `handle_new_user()`, `handle_user_updated()`                      | triggers only          | Keep `profiles` in step with `auth.users`                                 |
| `session_max_age()`                                               | definer functions only | The lifetime limit                                                        |

Banning runs in this order (`banUser` in
`src/features/admin/server/admin-service.ts`):

1. `private.admin_set_ban_reason` stores the reason. It starts with
   `assert_admin_target`, so this call is also what **authorizes** the admin: if
   the caller is not an admin, or is the target, it raises and nothing else runs.
2. The Auth admin API (`updateUserById` with `ban_duration`) bans the user. This
   uses the secret key, which bypasses RLS, and is why step 1 comes first.
3. `private.admin_revoke_sessions` deletes the user's sessions (it checks
   `assert_admin_target` again).

Lifting a ban is the same without step 3: `admin_set_ban_reason(user, null)`, then
`ban_duration: "none"`. Deleting a user calls `assert_admin_target` first, then
removes the avatars and uses the admin API.

## Session lifetime

Supabase sessions do not expire by default, and the time-box setting is a
paid-plan feature whose expired rows can outlive the limit. So the database
enforces it: `private.current_session_is_active()` requires
`auth.sessions.created_at` to be younger than `private.session_max_age()`
(7 days). Because every RLS policy, storage policy and admin function uses it,
one function covers them all.

- `getCurrentSession` calls `private.expire_current_session()` when the profile
  read comes back empty, which deletes an expired session row so its refresh
  token stops working.
- `record_session_device` purges the user's expired sessions at sign-in.
- `supabase/config.jsonc` sets `auth.sessions.timebox = "168h"` to match (hosted
  projects: Pro plan or above). A unit test keeps the two numbers equal.

**Trade-off: absolute versus sliding.** This is an _absolute_ limit: everyone is
signed out 7 days after signing in, even if active every day. A _sliding_
window (sign out after 7 days of inactivity) is friendlier and is closer to what
the pre-port app did according to its old docs (7 days, refreshed at most once a
day). It would use `auth.sessions.refreshed_at` and/or Supabase's
`inactivity_timeout` (Pro and above). Whether `refreshed_at` is updated reliably
by the Auth server has **not been verified**, so the absolute limit was chosen
because it cannot fail open. To switch, change `current_session_is_active()` and
`expire_current_session()` in a new migration.

## Storage

Bucket `avatars` is private, limited to 2 MiB and PNG, JPEG or WebP. Objects are
named `<user id>/<random>.<ext>`. Policies on `storage.objects`: select in your
own folder (admins: any folder), insert and delete in your own folder, no
update, all requiring an active session; no policy applies to `anon`. Uploads
run as the signed-in user, so these policies apply to them.

## Triggers

`app_on_auth_user_created` creates the profile (name from metadata or the email
prefix, `avatar_url` only if `https`, role always `user`) and a welcome
notification; a failure in the notification never blocks sign-up.
`app_on_auth_user_updated` mirrors email, verification and ban state.

## Tests

`supabase/tests/database/*.test.sql` (pgTAP, `pnpm db:test`) covers: grants and
role attributes, profile RLS and column grants, role escalation, revoked, banned
and expired sessions, admin functions including non-admin and self-targeting,
`app_server` without a role switch, avatar storage policies, notifications and
preferences, session functions and the auth triggers. Each file is a transaction
that rolls back.

They have so far been run against **stand-in** `auth` and `storage` schemas on
Postgres 16, not the real Supabase ones. Run `pnpm db:test` against the local
stack, and see [Deployment](../operations/deployment.md#check-on-a-hosted-project)
for what only a hosted project can confirm.

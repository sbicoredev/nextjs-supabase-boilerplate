# Database security

The database decides who can read or change what. The TypeScript checks are a
second layer, not the only one.

## Roles

| Role            | Used by                                           | Can do                                                                                                                                    |
| --------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `app_server`    | The Next.js server (login role in `DATABASE_URL`) | Nothing on its own: `NOINHERIT`, no `BYPASSRLS`, no table privileges. May `set role authenticated`, and run `private.create_notification` |
| `authenticated` | `app_server` inside a transaction                 | What the grants and policies below allow, for the user in the JWT claims                                                                  |
| `anon`          | Supabase Data API                                 | Nothing in schemas `app` or `private`                                                                                                     |
| `postgres`      | Migrations and the scripts that use `DIRECT_URL`  | Owner; never used by the running app                                                                                                      |

```mermaid
flowchart LR
  APP["Next.js server"] -->|"connects as"| AS["app_server<br/>no table privileges"]
  AS -->|"withRls: set role authenticated<br/>and the JWT claims, per transaction"| AU["authenticated<br/>grants and RLS policies apply"]
  AS -->|"asServer"| FN["private.create_notification<br/>and the health check"]
```

`withRls(claims, run)` opens a transaction, then runs
`set_config('request.jwt.claims', <claims>, true)` and
`set_config('role', 'authenticated', true)`. Both settings are
transaction-local, so they also work behind a transaction-mode pooler. A query
that forgets to switch roles fails with "permission denied" instead of returning
rows.

## Schemas

- `app` holds the tables (`profiles`, `session_devices`, `notifications`,
  `notification_preferences`). See [Database schema](../reference/database-schema.md).
- `private` holds `SECURITY DEFINER` functions. `EXECUTE` is revoked from `PUBLIC`
  and granted per role, and every function pins `search_path = ''`.

Neither schema is in `api.schemas` in `supabase/config.jsonc` (only `public` and
`graphql_public` are), so REST and GraphQL can't reach them. Since 30 October 2026
Supabase also no longer grants Data API access to new tables automatically.
`config.jsonc` must never list `app` or `private`, and a unit test checks that.

## Roles live in the database

`app.profiles.role` is `'admin'` or `'user'`, enforced by a constraint. It is
never read from `user_metadata`, which users can write themselves, and the sign-up
trigger ignores any role found in the metadata.

## Grants

- `authenticated` may `select` on `profiles`, and `update (name, avatar_path,
avatar_url, updated_at)` only. It can't write `role`, `email`, `banned_until` or
  `ban_reason`, and it can't insert or delete profiles.
- Notifications: `select`, `delete` and `update (status)`. No insert.
- Preferences: `select`, `insert` and `update`.
- `session_devices`: no grants at all. Only functions touch it.
- Constraints add another layer: an avatar path must start with the user's own id,
  an avatar URL must be `https`, and names are at most 100 characters.

## Row Level Security

Every table has RLS enabled. Each policy begins with
`private.current_session_is_active()` and then limits rows to `auth.uid()` (admins
may also read all profiles). `session_devices` has no policy, so only the `private`
functions can touch it.

## The private functions

| Function                                                          | Callable by            | Purpose                                                                   |
| ----------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------- |
| `current_session_is_active()`                                     | authenticated          | The gate used by every policy                                             |
| `is_admin()`                                                      | authenticated          | Active session and `role = 'admin'`                                       |
| `assert_admin_target(uuid)`                                       | authenticated          | Raises unless the caller is an admin and the target is **not** the caller |
| `admin_set_role`, `admin_set_ban_reason`, `admin_revoke_sessions` | authenticated          | Admin operations; each starts with `assert_admin_target`                  |
| `list_my_sessions()`, `revoke_my_session(uuid)`                   | authenticated          | The caller's own sessions                                                 |
| `record_session_device(text, text)`                               | authenticated          | Upserts device info and purges the caller's expired sessions              |
| `expire_current_session()`                                        | authenticated          | Deletes the caller's own session if it is past the lifetime               |
| `create_notification(...)`                                        | `app_server` only      | Server-side notification creation                                         |
| `handle_new_user()`, `handle_user_updated()`                      | triggers only          | Keep `profiles` in step with `auth.users`                                 |
| `session_max_age()`                                               | definer functions only | The lifetime limit                                                        |

### How banning works

Banning (`banUser` in `src/features/admin/server/admin-service.ts`) runs in a
fixed order, and the order matters.

```mermaid
sequenceDiagram
  participant S as banUser
  participant D as Postgres
  participant A as Auth admin API

  S->>D: admin_set_ban_reason (starts with assert_admin_target)
  Note over S,D: Raises if the caller is not an admin<br/>or is the target. Nothing else runs.
  S->>A: updateUserById with ban_duration (secret key, bypasses RLS)
  S->>D: admin_revoke_sessions (checks assert_admin_target again)
```

1. `private.admin_set_ban_reason` stores the reason. It starts with
   `assert_admin_target`, so this call is also what **authorizes** the admin: if
   the caller isn't an admin, or is the target, it raises and nothing else runs.
2. The Auth admin API (`updateUserById` with `ban_duration`) bans the user. It
   uses the secret key, which bypasses RLS, and that's why step 1 comes first.
3. `private.admin_revoke_sessions` deletes the user's sessions (and checks
   `assert_admin_target` again).

Lifting a ban is the same without step 3: `admin_set_ban_reason(user, null)`, then
`ban_duration: "none"`. Deleting a user calls `assert_admin_target` first, then
removes the avatars and uses the admin API.

## Session lifetime

Supabase sessions don't expire by default, and the time-box setting is a
paid-plan feature whose expired rows can outlive the limit. So the database
enforces the lifetime itself: `private.current_session_is_active()` requires
`auth.sessions.created_at` to be younger than `private.session_max_age()` (7
days). Every RLS policy, storage policy and admin function uses that check, so one
function covers all of them.

```mermaid
flowchart TD
  Q["Any query or storage request<br/>passes through a policy"] --> G{"current_session_is_active()"}
  G -->|"Session exists, user not banned,<br/>younger than 7 days"| OK["Rows are visible"]
  G -->|"Revoked, banned or expired"| NO["No rows"]
  NO --> E["getCurrentSession calls expire_current_session()<br/>which deletes the row if it is expired,<br/>so the refresh token dies"]
```

- `getCurrentSession` calls `private.expire_current_session()` when the profile
  read comes back empty. That deletes an expired session row so its refresh token
  stops working.
- `record_session_device` purges the user's expired sessions at sign-in.
- `supabase/config.jsonc` sets `auth.sessions.timebox = "168h"` to match (hosted
  projects need the Pro plan or above). A unit test keeps the two numbers equal.

**Trade-off: absolute versus sliding.** This is an _absolute_ limit: everyone is
signed out 7 days after signing in, even if they're active every day. A _sliding_
window (sign out after 7 days of inactivity) is friendlier. It would use
`auth.sessions.refreshed_at` and/or Supabase's `inactivity_timeout` (Pro and
above). The absolute limit was chosen because it doesn't depend on how Auth
updates `refreshed_at`, so it can't fail open. To switch, change
`current_session_is_active()` and `expire_current_session()` in a new migration.

## Storage

The `avatars` bucket is private, limited to 2 MiB, and accepts PNG, JPEG or WebP.
Objects are named `<user id>/<random>.<ext>`. Policies on `storage.objects` let a
user select objects in their own folder (admins: any folder), and insert and
delete in their own folder. There's no update policy, every policy requires an
active session, and nothing applies to `anon`. Uploads run as the signed-in user,
so these policies apply to them.

## Triggers

`app_on_auth_user_created` creates the profile (name from metadata or the email
prefix, `avatar_url` only if it is `https`, role always `user`) and a welcome
notification. If the notification fails, sign-up still goes through.
`app_on_auth_user_updated` mirrors email, verification and ban state.

## Tests

`supabase/tests/database/*.test.sql` (pgTAP, run with `pnpm db:test`) covers:

- grants and role attributes,
- profile RLS and column grants, and role escalation,
- revoked, banned and expired sessions,
- admin functions, including non-admin and self-targeting calls,
- `app_server` without a role switch,
- avatar storage policies,
- notifications and preferences,
- session functions and the auth triggers.

Each file runs in a transaction that rolls back. For checks that only a hosted
project can confirm, see
[Deployment](../operations/deployment.md#check-on-a-hosted-project).

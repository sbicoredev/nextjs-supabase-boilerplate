# Database schema

Supabase Postgres, with the tables managed by Drizzle. The columns are defined in the
`db-schema.ts` file of each feature under `src/features/*/server/`, which
`src/server/db/schema.ts` collects. Grants, policies, functions and triggers are
hand-written SQL in `supabase/migrations/`.

Column names are snake_case in SQL and camelCase in Drizzle. Timestamps are
`timestamp with time zone`. All tables are in the schema **`app`**, which the Supabase
Data API doesn't expose, and all of them have row level security enabled.

## Entity relationships

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "one profile each"
  PROFILES ||--o{ NOTIFICATIONS : "receives"
  PROFILES ||--o| NOTIFICATION_PREFERENCES : "optional row"
  AUTH_USERS ||--o{ SESSION_DEVICES : "keyed by Auth session id"
```

Supabase owns `auth.users`, `auth.sessions`, `auth.identities` and `storage.*`. The
app reads them only through `private.*` functions and policies. Every foreign key to
`auth.users` or `app.profiles` uses `ON DELETE CASCADE`, so deleting a user removes
their data.

## `app.profiles`

There's one row per `auth.users` row, created by the trigger
`app_on_auth_user_created`.

| Column           | Type        | Notes                                                           |
| ---------------- | ----------- | --------------------------------------------------------------- |
| `id`             | uuid, PK    | FK to `auth.users.id`, cascade                                  |
| `email`          | text        | not null; mirrored from `auth.users`                            |
| `email_verified` | boolean     | not null, default `false`; mirrored                             |
| `name`           | text        | not null, default `''`; at most 100 characters                  |
| `avatar_path`    | text        | object in the private `avatars` bucket; must start with `<id>/` |
| `avatar_url`     | text        | picture from an OAuth provider; must start with `https://`      |
| `role`           | text        | `admin` or `user` (check constraint), default `user`            |
| `banned_until`   | timestamptz | mirrored from `auth.users.banned_until`                         |
| `ban_reason`     | text        | set through `private.admin_set_ban_reason`                      |
| `created_at`     | timestamptz | not null, default now                                           |
| `updated_at`     | timestamptz | not null, default now, set on update                            |

Grants for `authenticated`: `select`, and `update (name, avatar_path, avatar_url,
updated_at)` only (no insert, no delete). Policies: a user reads and updates their own
row, admins read all rows, and every policy requires a live session.

## `app.session_devices`

This holds the browser and IP captured at sign-in, for the sessions screen (Auth itself
only sees the server). It has no grants and no policies, so only the `private`
functions touch it.

| Column       | Type     | Notes                                    |
| ------------ | -------- | ---------------------------------------- |
| `session_id` | uuid, PK | the Auth session id                      |
| `user_id`    | uuid     | not null, FK to `auth.users.id`, cascade |
| `user_agent` | text     | truncated to 500 characters              |
| `ip`         | text     | truncated to 64 characters               |

## `app.notifications`

| Column       | Type        | Notes                                                             |
| ------------ | ----------- | ----------------------------------------------------------------- |
| `id`         | uuid, PK    | default `gen_random_uuid()`                                       |
| `user_id`    | uuid        | not null, FK to `app.profiles.id`, cascade                        |
| `title`      | text        | not null                                                          |
| `body`       | text        | not null                                                          |
| `status`     | text        | `unread` (default) or `read` (`notification_status_check`)        |
| `actions`    | jsonb       | nullable; array of `{ id, label, href, style? }` (see `types.ts`) |
| `created_at` | timestamptz | not null, default now                                             |

There's an index, `notification_user_id_created_at_idx`, on `(user_id, created_at)`.
`authenticated` may `select`, `delete` and `update (status)` on their own rows, and has
no `insert` grant. Notifications are created only by `private.create_notification`,
which only `app_server` (and the sign-up trigger) can run.

## `app.notification_preferences`

| Column                 | Type        | Notes                                                                                  |
| ---------------------- | ----------- | -------------------------------------------------------------------------------------- |
| `user_id`              | uuid, PK    | FK to `app.profiles.id`, cascade                                                       |
| `type`                 | text        | default `all`; `all`, `mentions` or `none`, validated by the app (no check constraint) |
| `mobile`               | boolean     | default `false`                                                                        |
| `communication_emails` | boolean     | default `false`                                                                        |
| `social_emails`        | boolean     | default `true`                                                                         |
| `marketing_emails`     | boolean     | default `false`                                                                        |
| `updated_at`           | timestamptz | not null, set on update                                                                |

`authenticated` may `select`, `insert` and `update` its own row. Security emails aren't
stored, and the service always reports `securityEmails: true`. A user without a row
gets the defaults from `notification-service.ts`.

## Storage

The `avatars` bucket is private, 2 MiB, and accepts `image/png`, `image/jpeg` and
`image/webp`. Objects are named `<user id>/<random uuid>.<ext>`. Policies on
`storage.objects` let a user read, upload and delete objects in their own folder, and
admins read all. There's no update policy. Details are in
[Database security](../architecture/database-security.md#storage).

## Functions and triggers (schema `private`)

Who may call each function is listed in
[Database security](../architecture/database-security.md#the-private-functions).
There are two triggers on `auth.users`: `app_on_auth_user_created` (after insert;
creates the profile and a welcome notification) and `app_on_auth_user_updated` (after
a change to `email`, `email_confirmed_at` or `banned_until`; updates the mirrored
columns).

## Migrations

| File                                | Adds                                                                                                 |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `20261212081617_tables.sql`         | schema `app`; `profiles`, `session_devices`, `notifications`, `notification_preferences` (generated) |
| `20261212081619_security.sql`       | `app_server`, `private` functions, triggers, grants, RLS, avatar bucket and storage policies         |
| `20261212090000_session_expiry.sql` | `private.session_max_age()` (7 days), `expire_current_session()`, updated session functions          |

See [Database and migrations](../guides/database-and-migrations.md) for how to add
more.

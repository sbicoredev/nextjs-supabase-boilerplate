# Data layer

Supabase Postgres, accessed through [Drizzle ORM](https://orm.drizzle.team) and
the `pg` driver from the server only. The security model (roles, grants, RLS) is
in [Database security](database-security.md); this page is about how the code
reaches the database.

## Client

`src/server/db/client.ts` creates one `pg` `Pool` from `DATABASE_URL`, wraps it
with Drizzle and passes the full schema. The pool is created on first use, not
at import (builds run without a database URL), and cached on `globalThis` so hot
reloads do not open a new pool per edit. An error listener on the pool reports
failures on idle connections instead of crashing the process.

TLS is decided in `src/server/db/ssl.ts`: node-postgres connects in plaintext
unless told otherwise, so every host except `localhost`, `127.0.0.1`, `[::1]` and
`host.docker.internal` is verified (`rejectUnauthorized: true`, optionally with
`DATABASE_CA_CERT`). `DATABASE_SSL=verify|disable` overrides the default, and an
`sslmode` in the URL is ignored.

The Drizzle instance is **not exported**. The only ways to run a query are:

```ts
import { asServer, withRls } from "~/server/db/client";

// As the signed-in user, with RLS applied. `claims` come from getClaims().
await withRls(ctx.claims, (tx) => tx.select().from(profiles));

// Trusted server work with no user. app_server can do almost nothing.
await asServer((db) =>
  db.execute(sql`select private.create_notification(...)`)
);
```

- `withRls(claims, run)` opens a transaction and sets
  `request.jwt.claims` and `role = authenticated` for that transaction only (see
  [Database security](database-security.md#roles)). `claims` must be the verified
  claims from `getCurrentSession()` (they are `ctx.claims` in actions), never
  anything the client sent.
- `asServer(run)` runs as `app_server`, which has no table privileges. Today it is
  used for `private.create_notification(...)` and the health probe's `select 1`.
- `Tx` is the transaction type, for repository functions.

Because there is no way to get a connection without choosing an identity, a
query that forgets to do so is impossible to write by accident.

## Schema ownership

Each feature owns its tables in `features/<name>/server/db-schema.ts`.
`src/server/db/schema.ts` re-exports them so Drizzle Kit and the client see one
schema:

```ts
export * from "~/features/auth/server/db-schema";
export * from "~/features/notification/server/db-schema";
```

A new feature must add its export here, or `pnpm db:generate` will not see it.

All tables live in the Postgres schema `app` (`export const app = pgSchema("app")`
in `features/auth/server/db-schema.ts`; other features import it). Tables today:
`profiles`, `session_devices`, `notifications` and `notification_preferences`.
`auth.users` and the rest of Supabase's `auth` and `storage` schemas are owned by
Supabase; they are referenced (`authUsers` from `drizzle-orm/supabase`) but never
created by a migration. See [Database schema](../reference/database-schema.md).

## Repository and service split

```
action  ->  service  ->  repository  ->  withRls(claims, tx => ...)
```

- **Repository** (`repository.ts`): queries only. Each function takes a `Tx` and
  the owner id and puts the id in the `WHERE` clause, as a second guard next to
  RLS. Mutations that target one row use `.returning()` so the service can detect
  "not found".
- **Service** (`<name>-service.ts`): opens `withRls(claims, ...)`, calls the
  repository, maps rows to serialisable types (dates become ISO strings) and
  throws `ActionError` for expected failures. Server-only entry points such as
  `createNotification(userId, ...)` call `private.create_notification` through
  `asServer`; there is deliberately no client-facing action for them.
- **Auth, settings and admin services** also call Supabase Auth and Storage
  (`src/server/supabase/clients.ts`) and `private.*` functions
  (`select private.admin_set_role(...)` and so on) instead of plain queries where
  the database has to authorize the change.

Server Components call services directly (the dashboard layout calls
`getNotificationSummary(auth.claims)`). Only mutations travel through actions.

## Migrations

Drizzle Kit **writes** migrations; the Supabase CLI **applies** them.

```bash
pnpm db:generate      # diff src/**/db-schema.ts and write SQL into supabase/migrations
pnpm db:reset         # local: recreate the database from the migrations
pnpm db:push          # hosted: apply pending migrations to the linked project
```

`drizzle.config.ts` reads `src/server/db/schema.ts`, only looks at the `app`
schema, writes into `supabase/migrations` with timestamp prefixes (so the CLI
orders them), and keeps its journal and snapshots in `supabase/migrations/meta`.
Commit all of it. Migrations today:

| File                                | Adds                                                                                   |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| `20261212081617_tables.sql`         | schema `app` and its four tables (generated)                                           |
| `20261212081619_security.sql`       | `app_server`, grants, RLS, `private.*` functions, triggers, storage policies (by hand) |
| `20261212090000_session_expiry.sql` | the 7-day session lifetime (by hand)                                                   |

Drizzle cannot express grants, policies, functions or triggers, so those are
written by hand in new migration files, never edited into an old one. Details and
the safe-change rules are in [Database and migrations](../guides/database-and-migrations.md).

`drizzle-kit migrate` and `drizzle-kit push` are **not** used: the Supabase CLI
keeps the history of applied migrations, and running Drizzle's own migrator or
push against the project would bypass it.

## Conventions

- Primary keys are `uuid`. App tables use `defaultRandom()`; `profiles.id` is the
  `auth.users` id.
- Timestamps use `timestamp with time zone`. `updated_at` columns use
  `$onUpdate`.
- User-owned tables reference `auth.users` (or `app.profiles`) with
  `onDelete: "cascade"`, so deleting a user removes their data.
- Every table in `app` needs RLS, explicit column and operation grants and
  policies in a hand-written migration, plus a pgTAP test. The test in
  `001_roles_and_grants.test.sql` fails when a table appears that it does not
  list.
- Add an index for the foreign key and for the dominant sort, for example
  `notification_user_id_created_at_idx` on `(user_id, created_at)`.
- Use `check` constraints for what the database must guarantee (roles, status
  values, an avatar path that starts with the owner's id).
- Use `jsonb` with `.$type<T>()` for structured, rarely queried data such as
  notification actions.

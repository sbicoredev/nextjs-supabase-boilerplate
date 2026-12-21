# Data layer

The app talks to Supabase Postgres through [Drizzle ORM](https://orm.drizzle.team)
and the `pg` driver, from the server only. The security model (roles, grants, RLS)
is covered in [Database security](database-security.md). This page is about how the
code reaches the database.

## Client

`src/server/db/client.ts` creates one `pg` `Pool` from `DATABASE_URL`, wraps it with
Drizzle and passes in the full schema. The pool is created on first use, not at
import (builds run without a database URL), and it's cached on `globalThis` so hot
reloads don't open a new pool for every edit. An error listener on the pool reports
failures on idle connections instead of crashing the process.

`src/server/db/ssl.ts` decides about TLS. node-postgres connects in plaintext
unless told otherwise, so every host except `localhost`, `127.0.0.1`, `[::1]` and
`host.docker.internal` is verified (`rejectUnauthorized: true`, optionally with
`DATABASE_CA_CERT`). `DATABASE_SSL=verify|disable` overrides the default, and an
`sslmode` in the URL is ignored.

The Drizzle instance is **not exported**. There are only two ways to run a query:

```ts
import { asServer, withRls } from "~/server/db/client";

// As the signed-in user, with RLS applied. `claims` come from getClaims().
await withRls(ctx.claims, (tx) => tx.select().from(profiles));

// Trusted server work with no user. app_server can do almost nothing.
await asServer((db) =>
  db.execute(sql`select private.create_notification(...)`)
);
```

- `withRls(claims, run)` opens a transaction and sets `request.jwt.claims` and
  `role = authenticated` for that transaction only (see
  [Database security](database-security.md#roles)). `claims` must be the verified
  claims from `getCurrentSession()` (they're `ctx.claims` in actions), never
  anything the client sent.
- `asServer(run)` runs as `app_server`, which has no table privileges. Today it
  serves `private.create_notification(...)` and the health probe's `select 1`.
- `Tx` is the transaction type, for repository functions.

Because there's no way to get a connection without choosing an identity, forgetting
to do so isn't something you can do by accident.

## Schema ownership

Tables live below the features, in `src/server/db/tables/` (`app.ts`, `profiles.ts`,
`notifications.ts`), so the shared auth code and every feature can use them without
importing a feature. `src/server/db/schema.ts` re-exports them so Drizzle Kit and
the client see a single schema:

```ts
export * from "./tables/app";
export * from "./tables/notifications";
export * from "./tables/profiles";
```

A new table adds its export here, or `pnpm db:generate` won't see it.

All tables live in the Postgres schema `app` (`export const app = pgSchema("app")`
in `tables/app.ts`). Today that's `profiles`, `session_devices`, `notifications` and
`notification_preferences`. `auth.users` and the rest of Supabase's `auth` and `storage` schemas belong to
Supabase. The code references them (`authUsers` from `drizzle-orm/supabase`) but no
migration creates them. See [Database schema](../reference/database-schema.md).

## Repository and service split

```mermaid
flowchart LR
  A["Action"] --> S["Service"] --> R["Repository"] --> W["withRls(claims, tx => ...)"] --> D[("Postgres")]
```

- **Repository** (`repository.ts`) holds queries only. Each function takes a `Tx`
  and the owner id, and puts the id in the `WHERE` clause as a second guard next to
  RLS. Mutations that target one row use `.returning()` so the service can detect
  "not found".
- **Service** (`<name>-service.ts`) opens `withRls(claims, ...)`, calls the
  repository, maps rows to serializable types (dates become ISO strings) and throws
  `ActionError` for expected failures. Server-only entry points such as
  `createNotification(userId, ...)` call `private.create_notification` through
  `asServer`. They have no client-facing action on purpose.
- **Auth, settings and admin services** also call Supabase Auth and Storage
  (`src/server/supabase/clients.ts`) and `private.*` functions
  (`select private.admin_set_role(...)` and so on) instead of plain queries, where
  the database has to authorize the change.

Server Components call services directly (the dashboard layout calls
`getNotificationSummary(auth.claims)`). Only mutations travel through actions.

## Migrations

Drizzle Kit **writes** migrations, and the Supabase CLI **applies** them.

```mermaid
flowchart LR
  E["Edit server/db/tables"] --> G["pnpm db:generate<br/>Drizzle Kit writes SQL"]
  G --> H["Hand-write grants, RLS,<br/>functions and triggers<br/>in a new migration"]
  H --> L["Local: supabase start,<br/>db:reset or migration up"]
  H --> R["Hosted: pnpm db:push"]
```

```bash
pnpm db:generate      # diff src/server/db/tables/*.ts and write SQL into supabase/migrations
pnpm db:reset         # local: recreate the database from the migrations
pnpm db:push          # hosted: apply pending migrations to the linked project
```

`drizzle.config.ts` reads `src/server/db/schema.ts`, only looks at the `app` schema,
writes into `supabase/migrations` with timestamp prefixes (so the CLI orders them),
and keeps its journal and snapshots in `supabase/migrations/meta`. Commit all of it.
The migrations today:

| File                                | Adds                                                                                   |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| `20261212081617_tables.sql`         | schema `app` and its four tables (generated)                                           |
| `20261212081619_security.sql`       | `app_server`, grants, RLS, `private.*` functions, triggers, storage policies (by hand) |
| `20261212090000_session_expiry.sql` | the 7-day session lifetime (by hand)                                                   |

Drizzle can't express grants, policies, functions or triggers, so those are
written by hand in new migration files, never edited into an old one. The details
and the safe-change rules are in
[Database and migrations](../guides/database-and-migrations.md).

`drizzle-kit migrate` and `drizzle-kit push` are **not** used. The Supabase CLI
keeps the history of applied migrations, and running Drizzle's own migrator or push
against the project would bypass it.

## Conventions

- Primary keys are `uuid`. App tables use `defaultRandom()`, and `profiles.id` is
  the `auth.users` id.
- Timestamps use `timestamp with time zone`. `updated_at` columns use `$onUpdate`.
- User-owned tables reference `auth.users` (or `app.profiles`) with
  `onDelete: "cascade"`, so deleting a user removes their data.
- Every table in `app` needs RLS, explicit column and operation grants and policies
  in a hand-written migration, plus a pgTAP test. The test in
  `001_roles_and_grants.test.sql` fails when a table appears that it doesn't list.
- Add an index for the foreign key and for the dominant sort, for example
  `notification_user_id_created_at_idx` on `(user_id, created_at)`.
- Use `check` constraints for what the database must guarantee (roles, status
  values, an avatar path that starts with the owner's id).
- Use `jsonb` with `.$type<T>()` for structured, rarely queried data such as
  notification actions.

## Where queries and SQL live

- **Actions** are thin: validate, call a service. **Services** orchestrate (several
  steps, Supabase calls, authorization). **Repositories** build Drizzle queries and
  take a transaction from `withRls`. `src/server/db/repositories/profiles.ts` is shared
  by auth, settings, admin and storage; the notification feature has its own.
- Calls to the `private.*` functions are written once, in `src/server/db/rpc.ts`, as
  typed wrappers (`rpc.listMySessions(tx)`, `rpc.adminSetRole(tx, id, role)`). A test
  checks that every function it calls is defined in a migration, and that no other
  file writes `private.*` SQL.
- The connection pool has explicit limits (`DATABASE_POOL_MAX`, a 5 s connect timeout,
  a 15 s statement timeout), so a busy pool or a stuck query fails fast instead of
  hanging requests.

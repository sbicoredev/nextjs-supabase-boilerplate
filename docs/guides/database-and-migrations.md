# Database and migrations

How to change the schema, apply migrations and work with the local database.
Drizzle Kit **writes** migrations and the Supabase CLI **applies** them. The
security side (grants, RLS, functions) is hand-written SQL; see
[Database security](../architecture/database-security.md).

## The normal workflow

```mermaid
flowchart TD
  A["Edit the table in<br/>features/name/server/db-schema.ts"] --> B["Make sure it is exported from<br/>src/server/db/schema.ts"]
  B --> C["pnpm db:generate"]
  C --> D["Read the generated SQL"]
  D --> E{"Do users touch the new<br/>table or column?"}
  E -->|"Yes"| F["Write a new migration<br/>for grants, RLS and functions"]
  E -->|"No"| G
  F --> G["Apply locally and run pnpm db:test"]
  G --> H["Commit the .sql files<br/>and supabase/migrations/meta"]
```

1. Edit the table in the feature's `server/db-schema.ts`.
2. Make sure the table is exported from `src/server/db/schema.ts`.
3. Generate a migration:

   ```bash
   pnpm db:generate
   ```

4. Read the generated SQL in `supabase/migrations/`. Check that it does what you
   meant, especially renames (Drizzle may generate a drop and an add) and
   `NOT NULL` columns on tables that already have rows.
5. If you added a table or a column that users touch, write a **new** migration
   for grants, RLS policies and functions. Drizzle can't generate these. Give it a
   later timestamp than every existing file, for example
   `20270105120000_bookmarks_security.sql`.
6. Apply it to the local database:

   ```bash
   pnpm exec supabase migration up    # applies only what is pending
   pnpm db:test                       # pgTAP
   ```

   Or start from scratch with `pnpm db:reset` (see below).

7. Commit the new `.sql` files **and** the changes under
   `supabase/migrations/meta/` (the journal and snapshot Drizzle uses to work out
   the next diff).

Never edit a migration that has already been applied somewhere else. Add a new one.
Migration files are named `<timestamp>_<name>.sql` (`migrations.prefix:
"supabase"` in `drizzle.config.ts`), which is the order the Supabase CLI applies
them in.

## Resetting local data

```bash
pnpm db:reset                  # recreate the local database from the migrations
APP_DB_PASSWORD='choose-16-or-more-characters' pnpm db:app-password
pnpm db:seed
```

`db:reset` deletes **all** local data, including users, and the `app_server` role
loses its password because the migrations create it without one. Run
`pnpm db:app-password` and `pnpm db:seed` again. `make db-reset` asks for
confirmation first. `pnpm supabase:stop --no-backup` also drops the data volumes.

`pnpm db:studio` opens Drizzle Studio using `DIRECT_URL`.

## Applying migrations in other environments

| Where  | How                                                                                        |
| ------ | ------------------------------------------------------------------------------------------ |
| Local  | `pnpm supabase:start` applies them on first start; `pnpm exec supabase migration up` later |
| CI     | `pnpm exec supabase start` applies them; see [CI/CD](../operations/ci-cd.md)               |
| Hosted | `pnpm exec supabase link --project-ref <ref>`, then `pnpm db:push` (below)                 |

The runtime image contains no migrations and no Supabase CLI. Migrations are
applied from a checkout, a CI job or a developer machine.

### Hosted project

```bash
pnpm exec supabase login
pnpm exec supabase link --project-ref <project-ref>
pnpm db:push --dry-run         # list what would be applied
pnpm db:push                   # apply to the linked project
```

In CLI 3.6, `supabase db push` targets the **local** database unless `--remote` is
passed. The `db:push` script passes it, so it always means the linked project.
Check which project is linked before you run it.

The first push needs a role that can read and delete `auth.sessions`. The migration
stops with an explicit error if it can't. After the first push, set the runtime
role's password with the owner connection:

```bash
APP_DB_PASSWORD="$(openssl rand -hex 24)" pnpm db:app-password   # DIRECT_URL points at the hosted database
```

Use the same password in `DATABASE_URL` (the pooler string, user
`app_server.<project-ref>`). Then work through
[Deployment](../operations/deployment.md#check-on-a-hosted-project), because several
properties of a hosted project can't be confirmed from a local stack.

The `--dry-run` output should list only the `.sql` files. `supabase/migrations/meta`
isn't a migration, so check that the CLI ignores it.

## Safe schema changes

Deploys overlap: for a short time the old app version runs against the new schema.
Prefer changes that work with both:

- **Add, then backfill, then constrain.** Add a nullable column, deploy code that
  writes it, backfill, then add `NOT NULL` in a later migration.
- **Rename in steps.** Add the new column, copy, switch reads, and drop the old
  one later.
- **Drop last.** Remove the code that uses a column before dropping it.
- **Keep grants in step.** A new column the user may write needs an explicit column
  grant. A new table needs grants, RLS and policies, or nobody can use it (that's
  the safe way to fail).
- **Replace functions, don't edit them.** Use `create or replace function` in a new
  migration, and keep `revoke all ... from public` and the explicit `grant
execute` for the new version.

## Seed data

`pnpm db:seed` (`scripts/seed.ts`) creates `admin@example.com` through the Auth
admin API (secret key) and then sets `role = 'admin'` on its profile through
`DIRECT_URL`, which the running app deliberately can't do. It doesn't create demo
data, because the welcome notification comes from the sign-up trigger.

The default password is in the file, so the script uses it for a local stack only
and refuses any other project unless you set `SEED_ADMIN_EMAIL` and
`SEED_ADMIN_PASSWORD`. Extend it for your own fixtures, and keep that guard.

## Connection settings

| Variable       | Used by                                                | Role                                               |
| -------------- | ------------------------------------------------------ | -------------------------------------------------- |
| `DATABASE_URL` | the running app (`src/server/db/client.ts`)            | `app_server`, which has no table privileges itself |
| `DIRECT_URL`   | `db:app-password`, `db:seed`, `db:studio`, e2e helpers | `postgres`, the owner; never used by the app       |

The `pg` pool uses its defaults. Change `src/server/db/client.ts` if you need
limits or a read replica. TLS is verified for every host except local ones
(`DATABASE_SSL`, `DATABASE_CA_CERT`); see
[Data layer](../architecture/data-layer.md#client).

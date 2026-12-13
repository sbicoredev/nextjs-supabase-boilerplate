# Database and migrations

How to change the schema, apply migrations and work with the local database.
Drizzle Kit **writes** migrations, the Supabase CLI **applies** them. The
security side (grants, RLS, functions) is hand-written SQL; see
[Database security](../architecture/database-security.md).

## The normal workflow

1. Edit the table in the feature's `server/db-schema.ts`.
2. Make sure the table is exported from `src/server/db/schema.ts`.
3. Generate a migration:

   ```bash
   pnpm db:generate
   ```

4. Read the generated SQL in `supabase/migrations/`. Check it does what you
   meant, especially renames (Drizzle may generate drop and add) and `NOT NULL`
   columns on tables that already have rows.
5. If you added a table or column that users touch, write a **new** migration for
   grants, RLS policies and functions. Drizzle cannot generate these. Name it
   with a later timestamp than every existing file, for example
   `20270105120000_bookmarks_security.sql`.
6. Apply it to the local database:

   ```bash
   pnpm exec supabase migration up    # applies only what is pending
   pnpm db:test                       # pgTAP
   ```

   or start from scratch with `pnpm db:reset` (see below).
7. Commit the new `.sql` files **and** the changes under
   `supabase/migrations/meta/` (the journal and snapshot Drizzle uses to compute
   the next diff).

Never edit a migration that has already been applied elsewhere. Add a new one.
Migration files are named `<timestamp>_<name>.sql` (`migrations.prefix:
"supabase"` in `drizzle.config.ts`), which is the order the Supabase CLI applies
them in.

## Resetting local data

```bash
pnpm db:reset                  # recreate the local database from the migrations
APP_DB_PASSWORD='choose-16-or-more-characters' pnpm db:app-password
pnpm db:seed
```

`db:reset` deletes **all** local data, including users, and the `app_server`
role loses its password because the migrations create it without one. Run
`pnpm db:app-password` and `pnpm db:seed` again. `make db-reset` asks first.
`pnpm supabase:stop --no-backup` also drops the data volumes.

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

In CLI 3.6, `supabase db push` targets the **local** database unless `--remote`
is passed; the `db:push` script passes it, so it always means the linked
project. Check which project is linked before you run it.

The first push needs a role that can read and delete `auth.sessions` (the
migration stops with an explicit error if it cannot). After the first push, set
the runtime role's password with the owner connection:

```bash
APP_DB_PASSWORD="$(openssl rand -hex 24)" pnpm db:app-password   # DIRECT_URL points at the hosted database
```

and use the same password in `DATABASE_URL` (the pooler string, user
`app_server.<project-ref>`). Then work through
[Deployment](../operations/deployment.md#check-on-a-hosted-project): several
properties of a hosted project cannot be confirmed from a local stack.

Whether the CLI ignores `supabase/migrations/meta` (it is not a migration file)
on a hosted push has not been verified.

## Safe schema changes

Deploys overlap: for a short time the old app version runs against the new
schema. Prefer changes that are compatible with both:

- **Add, then backfill, then constrain.** Add a nullable column, deploy code that
  writes it, backfill, then add `NOT NULL` in a later migration.
- **Rename in steps.** Add the new column, copy, switch reads, drop the old one
  later.
- **Drop last.** Remove code that uses a column before dropping it.
- **Keep grants in step.** A new column the user may write needs an explicit
  column grant; a new table needs grants, RLS and policies, or nobody can use it
  (that is the safe failure).
- **Replace functions, do not edit them.** Use `create or replace function` in a
  new migration, and keep `revoke all ... from public` and the explicit `grant
  execute` for the new version.

## Seed data

`pnpm db:seed` (`scripts/seed.ts`) creates `admin@example.com` through the Auth
admin API (secret key) and then sets `role = 'admin'` on its profile through
`DIRECT_URL`, which the running app is deliberately unable to do. It makes no
demo data: the welcome notification comes from the sign-up trigger.

The default password is in the file, so the script uses it for a local stack only
and refuses any other project unless you set `SEED_ADMIN_EMAIL` and
`SEED_ADMIN_PASSWORD`. Extend it for your own fixtures and keep that guard.

## Connection settings

| Variable       | Used by                                                | Role                                               |
| -------------- | ------------------------------------------------------ | -------------------------------------------------- |
| `DATABASE_URL` | the running app (`src/server/db/client.ts`)            | `app_server`, which has no table privileges itself |
| `DIRECT_URL`   | `db:app-password`, `db:seed`, `db:studio`, e2e helpers | `postgres`, the owner; never used by the app       |

The `pg` pool uses its defaults; change `src/server/db/client.ts` if you need
limits or a read replica. TLS is verified for every host except local ones
(`DATABASE_SSL`, `DATABASE_CA_CERT`); see [Data layer](../architecture/data-layer.md#client).

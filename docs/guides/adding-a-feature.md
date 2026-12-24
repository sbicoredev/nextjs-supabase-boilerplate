# Adding a feature

`src/features/notification` is a complete, working feature: schema, repository,
service, actions, hooks and UI, with RLS and tests behind it. This guide walks
through building a new user-owned feature in the same shape. The running example is
a `bookmark` feature.

Two things work differently from a plain Next.js app, and the first steps are about
them. The database is the authority, so a table isn't finished until it has grants,
RLS and a pgTAP test. And queries run as the signed-in user through `withRls`.

```mermaid
flowchart LR
  T["1. Table<br/>server/db/tables"] --> M["2. Migration<br/>grants and RLS"]
  M --> R["3. Repository"] --> S["4. Service"]
  S --> Z["5. Zod schemas"] --> A["6. Actions"]
  A --> H["7. Hooks"] --> U["8. UI and barrel"]
  U --> PG["9. Page and nav"] --> TS["10. Tests"]
```

## 1. Define the table

`src/server/db/tables/bookmark.ts` (tables live below the features, so any layer can use them)

```ts
import { index, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { app } from "./app";
import { profiles } from "./profiles";

export const bookmark = app.table(
  "bookmarks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("bookmark_user_id_created_at_idx").on(table.userId, table.createdAt),
  ]
);
```

Tables go in the `app` schema (`app.table(...)`), which the Supabase Data API
doesn't expose. Re-export the file from `src/server/db/schema.ts`:

```ts
export * from "./tables/bookmark";
```

Generate the table migration (the SQL file **and** `supabase/migrations/meta`):

```bash
pnpm db:generate
```

## 2. Secure it, by hand

Drizzle can't write grants or policies. Add a **new** migration file after the
generated one, named `<timestamp>_bookmarks_security.sql` with a timestamp later
than every existing one. Nobody gets access to a new table in `app` by default.

```sql
-- Only what the app needs, and nothing for anon or service_role.
grant select, insert, delete on app.bookmarks to authenticated;

alter table app.bookmarks enable row level security;

-- `(select ...)` makes Postgres evaluate the function once per statement.
create policy bookmarks_own on app.bookmarks for all to authenticated
  using ((select private.current_session_is_active())
    and user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
```

Start every policy with `private.current_session_is_active()`. That's what makes a
revoked, banned or expired session lose access immediately, even while its token is
still valid. Never grant a column the user must not write (roles, owner ids, status
fields). Use column grants instead, as `app.profiles` does.

Then extend the pgTAP tests in `supabase/tests/database/`.
`001_roles_and_grants.test.sql` lists the expected tables and fails when one shows
up without being listed. You also need a test that proves user A can't read or
change user B's bookmarks and that a revoked session sees nothing (copy
`005_notifications.test.sql`). Apply the migration and run the tests:

```bash
pnpm db:reset && pnpm db:test
```

(`db:reset` deletes the local database, so run `pnpm db:app-password` and
`pnpm db:seed` afterwards. See [Database and migrations](database-and-migrations.md).)

## 3. Write the repository

`server/repository.ts` holds queries only. Each function takes a transaction and the
owner id explicitly.

```ts
import "server-only";

import { and, desc, eq } from "drizzle-orm";

import type { Tx } from "~/server/db/client";

import { bookmark } from "~/server/db/schema";

export function listByUser(tx: Tx, userId: string, limit: number) {
  return tx
    .select()
    .from(bookmark)
    .where(eq(bookmark.userId, userId))
    .orderBy(desc(bookmark.createdAt))
    .limit(limit);
}

export function remove(tx: Tx, userId: string, id: string) {
  return tx
    .delete(bookmark)
    .where(and(eq(bookmark.userId, userId), eq(bookmark.id, id)))
    .returning({ id: bookmark.id });
}
```

The `userId` filter is a second guard. RLS is the first.

## 4. Write the service

`server/bookmark-service.ts` runs the repository inside `withRls`, maps rows to
serializable types and throws `ActionError` for expected failures.

```ts
import "server-only";

import type { JwtPayload } from "@supabase/supabase-js";

import { ActionError } from "~/server/actions/action-error";
import { withRls } from "~/server/db/client";

import * as repository from "./repository";

export async function deleteBookmark(claims: JwtPayload, id: string) {
  const rows = await withRls(claims, (tx) =>
    repository.remove(tx, claims.sub, id)
  );
  if (rows.length === 0) {
    throw new ActionError("Bookmark not found.");
  }
}
```

`claims` must come from `getCurrentSession()` (in actions, that's `ctx.claims`),
never from anything the client sent. Work with no user behind it goes through
`asServer`, which can only run what's granted to `app_server`. Give it a
`private.*` function with an explicit `grant execute`, as
`private.create_notification` does.

## 5. Define the schemas

`schemas.ts` holds the Zod 4 schemas. **No `userId` field**, because the user comes
from the session.

```ts
import { z } from "zod";

export const bookmarkIdSchema = z.object({ id: z.uuid() });
export const createBookmarkSchema = z.object({
  url: z.url({ protocol: /^https?$/u }),
});
```

## 6. Write the actions

`actions/bookmark-action.ts`: pick the client that gives the guarantees you need
(see [Server actions](../architecture/server-actions.md)).

```ts
"use server";

import { rateLimitedAuthenticatedAction } from "~/server/actions/client";

import { bookmarkIdSchema } from "../schemas";
import { deleteBookmark } from "../server/bookmark-service";

export const deleteBookmarkAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "deleteBookmarkAction" })
  .inputSchema(bookmarkIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    await deleteBookmark(ctx.claims, parsedInput.id);
  });
```

Use `adminAction` for admin-only mutations, and back it with a `private.admin_*`
style function so the database refuses non-admins too. Use `authRoutesActionClient`
only for sign-in style flows that must be limited by IP.

## 7. Add hooks

`hooks/use-bookmarks.ts` uses TanStack Query. Turn `serverError` into a thrown
`Error` so the global toast handler fires. Copy
`src/features/notification/hooks/use-notifications.ts` if you want optimistic
updates.

Server Components should read through the service and pass the result as
`initialData`. Only mutations go through actions.

## 8. Build the UI and the public API

Put components in `components/` and export only client-safe symbols from
`index.ts`. Keep `server/` modules out of that barrel, and import them directly
(`~/features/bookmark/server/bookmark-service`) from server code.

Add a `moduleBoundaries` entry for the feature to `.rev-dep.config.jsonc` (copy
`feature-theme` and change the name). `pnpm test` fails until you do, and
`pnpm deps:check` checks the rules.

Each new Server Action also goes into a list in
`src/features/action-authorization.test.ts`, which fails until it is classified.

## 9. Add the page and navigation

```tsx
// src/app/(dashboard)/dashboard/bookmarks/page.tsx
export default async function BookmarksPage() {
  const { claims } = await requireSession();
  const items = await listBookmarks(claims);
  return <Bookmarks initialData={items} />;
}
```

Add an entry to `dashboardNav` in `src/configs/dashboard-config.ts`. For an admin
page, set `adminOnly: true` **and** call `requireAdmin()` in the page.

Call the guard in **every page**, not only in the layout. A layout doesn't render
again when someone navigates between pages inside it, so the page is where a
revoked session gets noticed. `getCurrentSession()` is cached per request, so the
extra call costs nothing when the layout has already made it.

## 10. Test it

- Write unit tests next to the code. `schemas.test.ts` is the pattern.
- Add a pgTAP file for every table and function you add (step 2).
- Add an e2e spec in `e2e/` for any user flow.

See [Testing](testing.md).

## Checklist

- [ ] Table in schema `app`, re-exported from `src/server/db/schema.ts`
- [ ] Generated migration committed with `supabase/migrations/meta`
- [ ] Hand-written migration with column and operation grants, RLS enabled and
      policies that start with `private.current_session_is_active()`
- [ ] pgTAP tests: table listed in `001`, cross-user access denied, dead session
      denied
- [ ] Every repository function takes a `Tx` and the owner id and uses it in
      `WHERE`
- [ ] No `userId` in any input schema; ownership comes from `ctx.claims`
- [ ] Each action has `metadata({ actionName })` and the correct client
- [ ] Barrel exports nothing server-only
- [ ] Boundary added to `.rev-dep.config.jsonc`, `pnpm deps:check` passes
- [ ] Actions classified in `action-authorization.test.ts`
- [ ] Page calls `requireSession()` / `requireAdmin()`, nav entry added
- [ ] New environment variables added to the env schema, `.env.example` and the
      [reference](../reference/environment-variables.md)
- [ ] Tests added; `pnpm typecheck && pnpm lint && pnpm test && pnpm db:test`
      pass
- [ ] Docs updated if behaviour or configuration changed

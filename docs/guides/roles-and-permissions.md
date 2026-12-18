# Roles and permissions

The template ships with two roles, `admin` and `user`. The role lives in
`app.profiles.role` (a `check` constraint allows only those two values) and
nowhere else. It's never stored in `user_metadata`, which users can write
themselves.

**The database enforces access.** RLS policies and the `private.admin_*`
functions make the call, and the TypeScript guards and the sidebar are conveniences
on top. See [Database security](../architecture/database-security.md) for how the
checks are layered.

```mermaid
flowchart TD
  UI["Sidebar flag adminOnly<br/>cosmetic only"] --> PG["requireAdmin() in the page<br/>404 for non-admins"]
  PG --> AC["adminAction<br/>checks the role in TypeScript"]
  AC --> DB["private.admin_* functions and RLS<br/>the check that really counts"]
```

## Using the existing roles

| Need                                | Do this                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------- |
| Page for signed-in users            | `const { user, claims } = await requireSession();` (`~/server/auth/guards`) |
| Page for admins only                | `const { claims } = await requireAdmin();` (404 for everyone else)          |
| Action for signed-in users          | `rateLimitedAuthenticatedAction`                                            |
| Action for admins                   | `adminAction`, backed by a `private.admin_*` function                       |
| Hide a sidebar link from non-admins | `adminOnly: true` in `src/configs/dashboard-config.ts`                      |
| Branch in a client component        | `const { user } = useAuth();` then `user.role` (dashboard only)             |

Call the page guard in every page, not only in the layout, because a layout doesn't
render again when someone navigates between pages inside it. The sidebar flag is
cosmetic. Always enforce on the server, and let the database refuse as well.

## Promote or demote users

- **In the UI:** go to **Dashboard, Users** and use the role selector on a row.
  This calls `private.admin_set_role`, which raises unless the caller is an admin
  with a live session, and refuses to target the caller's own account.
- **In development:** `pnpm db:seed` creates `admin@example.com` as an admin.
- **In an emergency,** as the database owner (`postgres`, for example in the SQL
  editor or with `DIRECT_URL`):

  ```sql
  update app.profiles set role = 'admin' where email = 'you@example.com';
  ```

  The running app can't do this: `app_server` and `authenticated` have no column
  grant on `role`. The change applies on the user's next request, because the role
  is read from the database every time.

## Adding a role

1. Add it to `ROLES` in `src/shared/constants/auth.ts`. `UserRole`, `setRoleSchema`
   and the permission rows all derive from it.
2. Change the check constraint in a **new migration** (drop and re-add
   `profiles_role_check`), and update the `role` enum in
   `src/features/auth/server/db-schema.ts` so Drizzle stays in step.
   `private.admin_set_role` accepts any text and relies on the constraint.
3. Decide what the role may do in SQL (see the next section). A new role has no
   more rights than `user` until a policy or function says otherwise.
4. Update the guards and UI that assume two roles: `adminAction`, `requireAdmin`
   and `private.is_admin()` compare against `'admin'` explicitly.
5. `STATEMENTS` in `src/shared/lib/permissions.ts` builds each row as
   `{ admin, user }`. Add your role so the permissions page shows it.
6. Extend `002_profiles_rls.test.sql` and `003_admin_functions.test.sql`.

## Custom permissions

The permissions page (`/dashboard/permissions`) is a **read-only table** written by
hand in `src/shared/lib/permissions.ts`. It documents the rules but doesn't enforce
them. Update it whenever you change a policy or function, or it will be wrong.

To add a rule, write it where it's enforced. Here's a sketch for an "editor" role
that may read every bookmark (adapt the names, and test it with pgTAP):

```sql
create function private.is_editor()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.current_session_is_active() and exists (
    select 1 from app.profiles p where p.id = auth.uid() and p.role = 'editor'
  )
$$;
revoke all on function private.is_editor() from public;
grant execute on function private.is_editor() to authenticated;

create policy bookmarks_editor_read on app.bookmarks for select to authenticated
  using ((select private.is_editor()));
```

Then add the TypeScript guard (a `requireRole`-style helper, or an `editorAction`
client next to `adminAction`) for a friendly error and a hidden page. Return
`ActionError(ErrorMessage.auth.forbidden)` when it fails.

## Organization or tenant scoping

The repository convention leaves room for this: every query takes a scoping id as
an explicit parameter ("`userId`, later `organizationId`"). If you add
multi-tenancy, put a membership table in `app` and write policies that check it
through a `private` helper (starting with `current_session_is_active()`). Keep
taking the scoping id from the session or the database, never from an action's
input.

## Testing access rules

- pgTAP is the main tool. `002_profiles_rls.test.sql` covers profile reads, column
  grants and role escalation. `003_admin_functions.test.sql` covers non-admins and
  self-targeting. `004_sessions.test.sql` covers revoked, banned and expired
  sessions. Run them with `pnpm db:test`.
- Unit test pure helpers such as schemas.
- `e2e/admin.spec.ts` checks that admin pages are 404 for normal users and that a
  ban ends a session at once. `e2e/smoke.spec.ts` checks that `/dashboard/users`
  redirects anonymous visitors to sign-in.

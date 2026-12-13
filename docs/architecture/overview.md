# Architecture overview

## The idea

Supabase provides Auth, Postgres and Storage. The Next.js server is the only
thing that talks to them. The browser talks to the Next.js server, never to
Supabase: there is no browser Supabase client and no public Supabase key, so
the Auth and Storage APIs are not reachable with anything a visitor holds.

```
Browser ──cookies──> Next.js server ──┬─> Supabase Auth      (publishable or secret key, server only)
                                      ├─> Supabase Storage   (as the signed-in user)
                                      └─> Postgres           (login role app_server, RLS)
```

## Request lifecycle

1. **`src/proxy.ts`** runs for page requests (not `api/` or static files). It
   rate-limits by client IP, refreshes the session with `getClaims()` (Server
   Components cannot set cookies, so the refresh has to happen here) and sends
   visitors without a session away from `/dashboard`. This gate is a
   convenience, not the security boundary.
2. **Server Components and Server Actions** call `getCurrentSession()`
   (`src/server/auth/get-current-session.ts`), the single place that learns who
   is calling:
   - `supabase.auth.getClaims()` verifies the JWT signature. `getSession()` is
     never trusted on the server.
   - A profile read under RLS then confirms the session is still alive. It
     returns nothing for a revoked session, a banned user or a session older
     than 7 days, even while the access token is still valid. For an expired
     session it also deletes the session row so the refresh token dies.
3. **Actions** run through the client hierarchy in `src/server/actions/client.ts`
   (rate limit, session, admin role) and call a **service**.
4. **Services** run queries through `withRls(claims, ...)`
   (`src/server/db/client.ts`): a transaction that sets the JWT claims and
   switches to the `authenticated` role, so every policy applies. Trusted
   server-only work uses `asServer(...)`, which can do almost nothing.
5. **The database decides.** Policies, column grants and `private.*` functions
   enforce who may read or change what, independently of the TypeScript.

## Layers

| Layer                 | Where                 | Responsibility                                                            |
| --------------------- | --------------------- | ------------------------------------------------------------------------- |
| Routing               | `src/app`             | Pages, layouts, route handlers; no logic                                  |
| Features              | `src/features/*`      | Actions, services, repositories, hooks, UI per feature                    |
| Server infrastructure | `src/server/*`        | Action clients, session, database, Supabase clients, rate limits, storage |
| Database              | `supabase/migrations` | Tables, RLS, grants, functions, triggers, storage policies                |

## Where each concern lives

| Concern                      | Module                                     | Page                                      |
| ---------------------------- | ------------------------------------------ | ----------------------------------------- |
| Sign-in, codes, sessions     | `src/features/auth/server/auth-service.ts` | [Authentication](authentication.md)       |
| Roles, RLS, session lifetime | `supabase/migrations/*.sql`                | [Database security](database-security.md) |
| Action clients and errors    | `src/server/actions`                       | [Server actions](server-actions.md)       |
| Limits                       | `src/server/rate-limit`, `src/proxy.ts`    | [Rate limiting](rate-limiting.md)         |
| Queries and migrations       | `src/server/db`, `src/features/*/server`   | [Data layer](data-layer.md)               |
| UI                           | `src/features/*/components`, `src/shared`  | [Frontend](frontend.md)                   |

## Two Supabase keys, used sparingly

- `SUPABASE_PUBLISHABLE_KEY` is used for ordinary Auth calls.
- `SUPABASE_SECRET_KEY` bypasses RLS. It is used to send `Sb-Forwarded-For`
  (so Supabase rate-limits the visitor's IP, not the server's) and by
  `createAdminClient()` for banning and deleting users and removing avatars,
  always after the database has authorized the caller. Supabase rejects secret
  keys sent with a browser-like `User-Agent`, so the visitor's agent is never
  forwarded.

Both keys are server-only environment variables; the client bundle contains only
`NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_APP_NAME`.

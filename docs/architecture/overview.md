# Architecture overview

How a request travels through the app, and which layer is responsible for what.

## The idea

Supabase provides Auth, Postgres and Storage, and the Next.js server is the only
thing that talks to them. The browser talks to the Next.js server and never to
Supabase: there's no browser Supabase client and no public Supabase key, so
nothing a visitor holds can reach the Auth or Storage APIs.

```mermaid
flowchart LR
  B["Browser"] -->|"cookies"| N["Next.js server"]
  N -->|"publishable or secret key,<br/>server only"| A["Supabase Auth"]
  N -->|"as the signed-in user"| S["Supabase Storage"]
  N -->|"login role app_server, RLS"| P[("Postgres")]
```

## Request lifecycle

```mermaid
sequenceDiagram
  participant B as Browser
  participant X as proxy.ts
  participant P as Page or Server Action
  participant S as Service
  participant D as Postgres

  B->>X: Request with session cookies
  X->>X: Rate limit by IP, refresh session with getClaims()
  X->>P: Continue, or redirect away from /dashboard
  P->>P: getCurrentSession() verifies the JWT, then reads the profile under RLS
  P->>S: Call the service with ctx.claims
  S->>D: withRls(claims) runs as the authenticated role
  D-->>S: Only the rows the policies allow
  S-->>P: Result
  P-->>B: Response
```

1. **`src/proxy.ts`** runs for page requests (not `api/` or static files). It
   rate-limits by client IP, refreshes the session with `getClaims()` (Server
   Components can't set cookies, so the refresh has to happen here) and sends
   visitors without a session away from `/dashboard`. That redirect is a
   convenience, not the security boundary.
2. **Server Components and Server Actions** call `getCurrentSession()`
   (`src/server/auth/get-current-session.ts`), the single place that finds out
   who is calling:
   - `supabase.auth.getClaims()` verifies the JWT signature. `getSession()` is
     never trusted on the server.
   - A profile read under RLS then confirms the session is still alive. It
     returns nothing for a revoked session, a banned user or a session older than
     7 days, even while the access token is still valid. For an expired session
     it also deletes the session row so the refresh token stops working.
3. **Actions** run through the client hierarchy in `src/server/actions/client.ts`
   (rate limit, session, admin role) and then call a **service**.
4. **Services** run queries through `withRls(claims, ...)`
   (`src/server/db/client.ts`): a transaction that sets the JWT claims and
   switches to the `authenticated` role, so every policy applies. Trusted
   server-only work goes through `asServer(...)`, which can do almost nothing.
5. **The database decides.** Policies, column grants and `private.*` functions
   enforce who may read or change what, whatever the TypeScript does.

## Layers

| Layer                 | Where                 | Responsibility                                                            |
| --------------------- | --------------------- | ------------------------------------------------------------------------- |
| Routing               | `src/app`             | Pages, layouts and route handlers; no logic                               |
| Features              | `src/features/*`      | Actions, services, repositories, hooks and UI for each feature            |
| Server infrastructure | `src/server/*`        | Action clients, session, database, Supabase clients, rate limits, storage |
| Database              | `supabase/migrations` | Tables, RLS, grants, functions, triggers and storage policies             |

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

- `SUPABASE_PUBLISHABLE_KEY` handles ordinary Auth calls.
- `SUPABASE_SECRET_KEY` bypasses RLS. The app uses it to send `Sb-Forwarded-For`
  (so Supabase rate-limits the visitor's IP instead of the server's) and, through
  `createAdminClient()` (`src/server/supabase/admin-client.ts`), to ban and delete users and remove avatars. Those admin
  calls always happen after the database has authorized the caller. Supabase
  rejects secret keys sent with a browser-like `User-Agent`, so the visitor's
  agent is never forwarded.

Both keys are server-only environment variables. The client bundle contains just
`NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_APP_NAME`.

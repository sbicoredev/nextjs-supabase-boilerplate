# Project structure

Where things live, and the few rules that keep the layout consistent.

```
src/
  app/                    Routing only: pages and layouts call into features and server
    (auth)/               sign-in, sign-up, verify-email, forgot/reset password
    (dashboard)/dashboard dashboard, notifications, users, permissions, settings/*
    (site)/               public pages
    api/                  session, avatars/[...path], health
    auth/callback/        OAuth code exchange
    sitemap.ts robots.ts manifest.ts global-error.tsx not-found.tsx
  features/               one folder per feature
    auth/                 forms, auth-service, cookies, profile table definition
    settings/             profile, email change, password, sessions, notification preferences
    notification/         the worked example: schema, repository, service, actions, hooks, UI
    admin/                users and permissions pages
    theme/                theme customizer
  server/
    actions/              next-safe-action clients, ActionError, middleware
    auth/                 getCurrentSession, guards, device recording
    db/                   Drizzle client (withRls, asServer), schema aggregator, TLS
    supabase/             server clients, cookie options, key selection
    storage/              avatar helpers, image type detection
    rate-limit/           limiters, request classification, OTP limits, responses
    get-ip.ts resolve-client-ip.ts
  shared/                 components, validated env, constants, hooks, utils
  configs/                site, dashboard navigation, auth configuration
  proxy.ts                session refresh, page rate limit, first dashboard gate
supabase/
  config.jsonc            local stack and Auth settings
  migrations/             SQL applied by the Supabase CLI (+ Drizzle's meta/)
  templates/              Auth email templates
  tests/database/         pgTAP tests
e2e/                      Playwright specs and helpers
scripts/                  seed.ts, set-app-password.ts, start-standalone.sh
```

## Ground rules

- `src/app` is for routing. Logic lives in `features/*` and `server/*`.
- A feature folder is self-contained: `server/` (repository, service),
  `schemas.ts`, `actions/`, `hooks/`, `components/`, and an `index.ts` that
  exports only client-safe code. Keep `server/` modules out of that barrel.
- Modules that must never reach the browser start with `import "server-only"`.
- Only `src/server/db/client.ts` creates database connections, and it exports
  `withRls` and `asServer`, not the Drizzle instance.
- Only `src/server/supabase/` creates Supabase clients. `createAuthClient` returns
  just `.auth` (it may carry the secret key), and `admin-client.ts`, which bypasses
  RLS, may be imported only by three audited files (enforced by lint). There is no
  browser client.
- Layers only import downward: `app → widgets → features → server → shared`. See
  [Dependency rules](../architecture/dependency-rules.md).
- Import with the `~/` aliases (`~/server/...`, `~/features/...`, `~/env/...`).

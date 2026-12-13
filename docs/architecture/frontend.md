# Frontend

React 19 with the Next.js App Router, Tailwind CSS 4 and shadcn/ui components.

## Layout tree and rendering strategy

The root layout renders only `<Providers>` (TanStack Query client, tooltip
provider, toaster). It has no `<html>`; each route group supplies its own.

| Group         | `<html>` set up by       | Theme source                                        | Rendering                     |
| ------------- | ------------------------ | --------------------------------------------------- | ----------------------------- |
| `(site)`      | `(site)/layout.tsx`      | `@wrksz/themes` `ThemeProvider` (class on `<html>`) | eligible for static rendering |
| `(auth)`      | `(auth)/layout.tsx`      | same                                                | eligible for static rendering |
| `(dashboard)` | `(dashboard)/layout.tsx` | `dashboard-theme` cookie read on the server         | dynamic                       |

Why the root layout stays free of `cookies()` and `headers()`: Next.js decides
whether a route is static from its whole layout tree. A single cookie read in the
root layout would make every page dynamic. Instead:

- The **dashboard** is authenticated and already dynamic, so
  `(dashboard)/dashboard/layout.tsx` verifies the session and loads
  notifications, and the group layout reads the theme cookie.
- **Public pages** ask the server who is signed in with a `useSessionUser()`
  query (`src/features/auth/hooks/use-session-user.ts`) that fetches
  `/api/session`, so the header can show "Sign in" or the user menu without
  making the page dynamic. There is no browser Supabase client; `/api/session`
  is rate limited per IP and per user. `AuthContext` (`useAuth()`) exists only inside
  the dashboard.

`src/app/global-not-found.tsx` returns a complete HTML document for URLs that
match no route, because the root layout has no `<html>` to wrap the plain
`not-found.tsx`. It requires `experimental.globalNotFound` in `next.config.ts`.

The static Content-Security-Policy (see [Security](../operations/security.md#content-security-policy))
is a second reason for this design: nonces would force every page to be dynamic.

## Data fetching

- **Server Components** call a feature's service (for example
  `getNotificationSummary(user.id)`) after a guard such as `requireUser()` or
  `requireAdmin()`.
- **Client Components** use TanStack Query hooks from `features/<name>/hooks`.
  Pass server-fetched data as `initialData` from the single place that mounts
  first so other consumers share the cached query.
- **Mutations** go through server actions wrapped in `useMutation`. The
  notification hooks show optimistic updates with rollback
  (`useOptimisticMutation`).

TanStack Query configuration (`src/shared/lib/query-client.ts`):

- `staleTime` of 60 seconds by default.
- A global `onError` for queries and mutations shows an error toast, unless the
  error is a Next.js redirect or the query or mutation sets
  `meta: { skipGlobalHandler: true }`.
- A new client per request on the server, one shared client in the browser.

## State

| Kind                 | Tool                            | Example                                                    |
| -------------------- | ------------------------------- | ---------------------------------------------------------- |
| Server state         | TanStack Query                  | notifications, sessions list                               |
| UI preferences       | Zustand with cookie persistence | theme customizer (`src/shared/contexts/theme-context.tsx`) |
| Forms                | TanStack Form + Zod             | sign-in, sign-up, settings forms                           |
| Session in dashboard | React context                   | `useAuth()`                                                |

The theme store persists to a cookie (`dashboard-theme`, `SameSite=Strict`,
24 hours) through `createCookieStorage` (`src/shared/lib/zustand-cookie-storage.ts`,
which uses the Cookie Store API). Storing it in a cookie rather than
`localStorage` lets the server render the right theme on the first paint.

## Components

- `src/shared/components/ui/`: shadcn/ui primitives (style `base-vega`, built on
  `@base-ui/react`, Lucide icons, RTL support). Add more with
  `pnpm ui:add <component>`. These files are excluded from coverage.
- `src/shared/components/`: shared composites: `dashboard-sidebar/`, `sections/`
  (site header, footer, nav), `app-breadcrumb`, `user-avatar`, `logo` and others.
- Feature components live in `features/<name>/components`.

The `cn()` helper in `src/shared/lib/utils.ts` merges Tailwind classes.

## Navigation

The dashboard sidebar is data-driven from `src/configs/dashboard-config.ts`
(`dashboardNav`). An item is either a link (`url`) or a group
(`parentUrl` with child `items`). `adminOnly: true` hides it from non-admins;
the page itself must still call `requireAdmin()`.

## Styling and theming

Tailwind CSS 4 is configured in CSS (`src/styles/globals.css`), not in a config
file. Design tokens are CSS custom properties (`--background`, `--primary`,
`--radius`, chart and sidebar colors) defined for `:root` and `.dark`. Seven
theme presets, fonts and dark-mode transitions are imported from
`src/styles/`. See [Theming](../guides/theming.md).

## Metadata and SEO

- `constructMetadata()` (`src/shared/lib/construct-metadata.ts`) builds titles
  (`%s - <site name>`), Open Graph and Twitter tags from `siteConfig`.
- `sitemap.ts` lists only public routes, derived from `AUTH_ROUTES`.
- `robots.ts` disallows `/dashboard` and `/api/`.
- `manifest.ts` is driven by `siteConfig`.

## Accessibility and internationalisation

The theme customizer can switch the dashboard to RTL (`pageDirection`), and the
shadcn configuration enables RTL support. The `lang` attribute is currently
fixed to `en`; there is no translation layer.

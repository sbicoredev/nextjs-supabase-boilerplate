# OAuth providers

Google and GitHub sign-in are built in but **off by default and untested in this
port**. Two switches must both be on: the provider in Supabase Auth, and the
button in the app.

## Enable a provider

1. Create an OAuth app in the provider's console.
2. Register the **Supabase** callback URL as its redirect URI. This is Supabase's
   URL, not the app's:

   | Where  | Callback URL                                         |
   | ------ | ---------------------------------------------------- |
   | Local  | `http://127.0.0.1:54321/auth/v1/callback`            |
   | Hosted | `https://<project-ref>.supabase.co/auth/v1/callback` |

3. Give Supabase the credentials.
   - Local: in `supabase/config.jsonc` set `auth.external.<provider>.enabled` to
     `true`, export `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and
     `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` (or the `GITHUB` pair) in the shell
     that runs `pnpm supabase:start`, and restart the stack.
   - Hosted: Authentication, Providers in the dashboard.
4. Allow the app's return URL. Locally `additional_redirect_urls` already lists
   `http://localhost:3000/auth/callback**`; on a hosted project add
   `https://your-app.example/auth/callback**` under URL configuration, and set
   the site URL.
5. Show the button: `AUTH_OAUTH_PROVIDERS=google,github` (either or both) in
   `.env`, then restart the app. The sign-in and sign-up pages read it at
   request time; no rebuild is needed.

Enabling a provider in the app without enabling it in Supabase makes the button
fail at Supabase.

## How it works

- `src/configs/auth-config.ts` exposes `enabledOAuthProviders`, read from
  `AUTH_OAUTH_PROVIDERS` (only `google` and `github` are accepted).
- `SocialSignIn` renders one button per enabled provider, or nothing.
- The button calls `oauthSignInAction`, which refuses providers that are not
  enabled, then `signInWithOAuth` with PKCE and `skipBrowserRedirect`, and
  redirects the browser to the provider. Google uses `prompt: "select_account"`.
  The PKCE verifier lives in a server-set httpOnly cookie.
- The return URL is `<NEXT_PUBLIC_APP_URL>/auth/callback?next=<path>`. `next` is
  checked with `getSafeRedirectPath` when the flow starts and again in the
  callback, so only same-origin paths work.
- `/auth/callback` (`src/app/auth/callback/route.ts`) exchanges the one-time code
  for a session cookie, records the device, and redirects to `next` (default
  `/dashboard`). The redirect is built from `NEXT_PUBLIC_APP_URL`, never from the
  `Host` header. Any failure goes back to `/signin`.
- The sign-up trigger copies the provider's name and picture into
  `app.profiles`. The picture is stored only if it is an `https` URL.
- A user created through OAuth has no password. Account deletion for such users
  needs a sign-in within the last 24 hours instead of a password.

## Production notes

- Redirect URIs must use your real origin and HTTPS.
- `NEXT_PUBLIC_APP_URL` (baked in at build time) must be the origin Supabase is
  allowed to redirect to.
- The CSP `img-src` lists only `*.googleusercontent.com` and
  `avatars.githubusercontent.com` for provider pictures. Add the host in
  `next.config.ts` when you add a provider with another picture host.
- The callback route is covered by the proxy's page rate limit and Supabase's own
  limits.
- Decide, and test, what happens when someone signs in with a provider using an
  address that already has a password account. `enable_manual_linking` is off in
  `config.jsonc`; the automatic linking behaviour was not examined in this port.

## Adding another provider

1. Add the id to `OAUTH_PROVIDERS` in `src/shared/constants/auth.ts`.
2. Accept it in the `AUTH_OAUTH_PROVIDERS` filter in `src/shared/env/server.ts`.
3. Enable it in Supabase (`auth.external.<provider>` in `config.jsonc` and the
   dashboard).
4. Add a label and icon to `PROVIDERS` in `social-sign-in.tsx`, and its picture
   host to the CSP `img-src` if it has one.
5. Document the credentials here and in `.env.example`.

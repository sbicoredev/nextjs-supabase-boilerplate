# Authentication

All of it runs on the server (`src/features/auth/server/auth-service.ts`,
`src/features/settings/server/profile-service.ts`), called from Server Actions.
Supabase Auth is the identity provider; the app keeps a profile row per user in
`app.profiles`.

## Cookies

`@supabase/ssr` stores the session in httpOnly, `SameSite=Lax` cookies, `Secure`
in production (`src/server/supabase/cookie-options.ts`). JavaScript in the
browser cannot read them. An httpOnly cookie (24 hours) also carries the email
address between the sign-up, verify and reset pages
(`src/features/auth/server/cookies.ts`).

## Flows

**Sign-up.** `signUp` with email, password and name. The server answers with the
same neutral result whether or not the address already exists. Supabase emails
a 6-digit code; the user enters it on `/verify-email` (`verifyOtp`). The
Supabase session that this creates is recorded as a device.

**Sign-in.** `signInWithPassword`. An unverified address gets a fresh code and
is sent to `/verify-email`. A banned user sees a suspension message. Errors
map to a fixed set of messages (`src/server/actions/auth-error-message.ts`);
unknown codes are masked and reported.

**Password reset.** `resetPasswordForEmail` sends a code; `verifyOtp` of type
`recovery` signs the user in, `updateUser` sets the new password, and
`signOut({ scope: "global" })` ends every session, so the user signs in again.

**Change password** (settings). The current password is required. The server
re-authenticates with `signInWithPassword` (Supabase enforces
`require_current_password` only for password sessions, not for sessions created
from a code) and also passes `current_password`. Supabase does not end other
sessions on a password change, so the app calls `signOut({ scope: "others" })`.
Re-authentication attempts are limited to 5 per 15 minutes per user.

**Change email.** Supabase sends one code to each address
(`double_confirm_changes`); the user verifies each separately
(`confirmEmailCodeAction` with `current` or `new`). Notification emails go out
after password and email changes.

**Delete account.** Accounts with a password must enter it; OAuth-only accounts
must have signed in within the last 24 hours. The server removes the avatar
files, then deletes the user through the admin API; profile, notifications,
preferences and device rows cascade.

**OAuth** (optional). `signInWithOAuth` with PKCE; Supabase redirects to
`/auth/callback`, which calls `exchangeCodeForSession` and redirects to a safe
internal path. The redirect URL is built from `NEXT_PUBLIC_APP_URL`, never from
the `Host` header. See [OAuth providers](../guides/oauth-providers.md). OAuth is
untested in this port.

## Sessions

- **Lifetime.** 7 days from sign-in, enforced in the database. See
  [Database security](database-security.md#session-lifetime).
- **List and revoke.** `private.list_my_sessions()` and
  `private.revoke_my_session()`; the settings page shows user agent and IP
  recorded by `recordSessionDevice` (Auth itself only sees the server).
- **Immediate effect.** Access tokens stay valid until they expire (an hour by
  default), so revoking a session also relies on the database check in every
  policy and in `getCurrentSession`.
- **Sign out.** `signOut({ scope: "local" })` for the current browser.

## Email codes

Codes are 6 digits, valid for 300 seconds, and may be requested once per 60
seconds per address (`supabase/config.jsonc`). Input is validated as exactly six
digits. Guessing is limited per address on top of Supabase's per-IP limits; see
[Rate limiting](rate-limiting.md#one-time-codes).

# Authentication

Everything here runs on the server (`src/features/auth/server/auth-service.ts` and
`src/features/settings/server/profile-service.ts`) and is called from Server
Actions. Supabase Auth is the identity provider, and the app keeps one profile row
per user in `app.profiles`.

## Cookies

`@supabase/ssr` stores the session in httpOnly, `SameSite=Lax` cookies, marked
`Secure` in production (`src/server/supabase/cookie-options.ts`). JavaScript in
the browser can't read them.

A second httpOnly cookie, valid for 24 hours, carries the email address between
the sign-up, verify and reset pages (`src/features/auth/server/cookies.ts`).

## Flows

### Sign-up

```mermaid
sequenceDiagram
  participant U as User
  participant N as Next.js server
  participant A as Supabase Auth

  U->>N: Name, email and password
  N->>A: signUp
  A-->>U: Email with a 6-digit code
  N-->>U: Neutral answer, sign-up-email cookie, redirect to /verify-email
  U->>N: The 6-digit code
  N->>A: verifyOtp
  A-->>N: Session
  N-->>U: Session cookies, device recorded, redirect to /dashboard
```

The server gives the same neutral answer whether or not the address already has
an account. The session that `verifyOtp` creates is recorded as a device.

### Sign-in

```mermaid
flowchart TD
  S["signInWithPassword"] --> R{"Result"}
  R -->|"Email not confirmed"| C["Send a fresh code<br/>redirect to /verify-email"]
  R -->|"Other error"| E["Map to a fixed message<br/>(a banned user sees a suspension notice)"]
  R -->|"Success"| D["Record the device<br/>redirect to /dashboard or a safe target"]
```

Errors map to a fixed set of messages (`src/server/actions/auth-error-message.ts`).
Unknown error codes are masked and reported.

### Password reset

```mermaid
flowchart LR
  A["resetPasswordForEmail<br/>sends a code"] --> B["verifyOtp<br/>type recovery, signs the user in"]
  B --> C["updateUser<br/>sets the new password"]
  C --> D["signOut global<br/>ends every session"]
  D --> E["User signs in again"]
```

### Change password

This is the one in settings. The current password is required. The server
re-authenticates with `signInWithPassword`, because Supabase enforces
`require_current_password` only for password sessions and not for sessions
created from a code. It also passes `current_password`.

Supabase doesn't end other sessions on a password change, so the app calls
`signOut({ scope: "others" })` itself. Re-authentication attempts are limited to 5
per 15 minutes per user.

### Change email

Supabase sends one code to each address (`double_confirm_changes`), and the user
verifies each one separately with `confirmEmailCodeAction` (`current` or `new`).
Notification emails go out after password and email changes.

### Delete account

Accounts with a password must enter it. OAuth-only accounts must have signed in
within the last 24 hours. The server removes the avatar files and then deletes the
user through the admin API. The profile, notifications, preferences and device rows
cascade.

### OAuth (optional)

The app calls `signInWithOAuth` with PKCE. Supabase redirects back to
`/auth/callback`, which calls `exchangeCodeForSession` and sends the user to a safe
internal path. The redirect URL is built from `NEXT_PUBLIC_APP_URL`, never from the
`Host` header. See [OAuth providers](../guides/oauth-providers.md).

## Sessions

- **Lifetime:** 7 days from sign-in, enforced in the database. See
  [Database security](database-security.md#session-lifetime).
- **Listing and revoking:** `private.list_my_sessions()` and
  `private.revoke_my_session()` back the settings page. It shows the user agent and
  IP captured by `recordSessionDevice`, because Auth itself only sees the server.
- **Immediate effect:** access tokens stay valid until they expire (an hour by
  default), so revoking a session also relies on the database check in every policy
  and in `getCurrentSession`.
- **Sign-out:** `signOut({ scope: "local" })` ends the current browser's session.

## Email codes

Codes are 6 digits, valid for 300 seconds, and can be requested once every 60
seconds per address (`supabase/config.jsonc`). Input must be exactly six digits.
Guessing is limited per address, on top of Supabase's per-IP limits; see
[Rate limiting](rate-limiting.md#one-time-codes).

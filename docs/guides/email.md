# Email

All transactional email is sent by **Supabase Auth**. The app has no mailer, no
SMTP settings and no email templates in code. The Next.js server only asks Auth
to send something (`signUp`, `resend`, `resetPasswordForEmail`, `updateUser`),
and Auth sends a message with a 6-digit code.

## Files

| File                                                    | Role                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------- |
| `supabase/config.jsonc` (`auth.email`)                  | Code length and expiry, resend interval, template and subject |
| `supabase/templates/confirmation.html`                  | Sign-up verification code                                     |
| `supabase/templates/recovery.html`                      | Password reset code                                           |
| `supabase/templates/email_change.html`                  | Email change code (sent to the old and the new address)       |
| `supabase/templates/password_changed_notification.html` | Notice after a password change                                |
| `supabase/templates/email_changed_notification.html`    | Notice after an email change                                  |
| `e2e/helpers/mailpit.ts`                                | Reads codes from the local mail catcher in browser tests      |

## What is sent, and when

| Email                   | Trigger                                                     | Subject                        |
| ----------------------- | ----------------------------------------------------------- | ------------------------------ |
| Verification code       | sign-up; sign-in with an unverified address; "resend"       | Verify your email              |
| Password reset code     | forgot password                                             | Reset your password            |
| Email change code (two) | change email: one to the current and one to the new address | Confirm your email change      |
| Password changed notice | password changed or reset                                   | Your password was changed      |
| Email changed notice    | email change completed                                      | Your email address was changed |

Codes are 6 digits and valid for 300 seconds. A new code can be requested once
per 60 seconds per address, and Supabase also caps the number of emails sent
(`auth.rate_limit.email_sent`). Every code template must print `{{ .Token }}`:
the app asks for codes, not links. The notification templates use `{{ .Email }}`
and `{{ .OldEmail }}`.

Security messages always go out. The notification preferences in settings only
affect messages your own code sends, and there are none yet.

## Local development

`supabase start` runs a mail catcher (Mailpit). Every message from Auth arrives
at <http://localhost:54324> and nothing leaves your machine. The e2e helper
reads the same instance through its API (`MAILPIT_URL`, default
`http://127.0.0.1:54324`).

After editing a template or `config.jsonc`, restart the stack:
`pnpm supabase:stop && pnpm supabase:start`.

## Hosted project

The hosted project does **not** read `supabase/templates` or `config.jsonc`.
Set the same things in the Supabase dashboard (Authentication):

- paste the five templates and set the subjects;
- keep the code templates on `{{ .Token }}`, code length 6, expiry 300 s;
- turn on "Confirm email", "Secure email change" and "Secure password change",
  and "Require current password when updating password";
- configure **custom SMTP**. The built-in sender is for testing only and is
  heavily limited. Use a provider with SPF, DKIM and DMARC set up for your
  sending domain.

These dashboard settings are on the [hosted-project checklist](../operations/deployment.md#check-on-a-hosted-project);
none of them has been verified against a real project.

## Add or change an email

1. Edit the HTML in `supabase/templates/`. Keep it self-contained (inline
   styles, no remote images you do not control).
2. Reference it from `auth.email.template` (or `auth.email.notification`) in
   `config.jsonc`, with a subject.
3. Restart the local stack and trigger the flow; open the message in Mailpit.
4. Mirror it in the hosted dashboard.

Supabase Auth only sends its own message types. To send other mail (a welcome
message, a digest) add a mailer to the app yourself, and check the user's
`notification_preferences` row before non-security mail.
Do not log addresses or message bodies.

## Production checklist

- Custom SMTP with SPF, DKIM and DMARC for the sending domain.
- The five templates and subjects match `supabase/templates`.
- Codes are 6 digits and expire in 300 s; confirmation, secure email change and
  secure password change are on.
- Watch the Auth logs in the dashboard for delivery errors after each change.

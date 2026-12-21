# Security policy

## Reporting a vulnerability

Please **don't** open a public issue for a security problem. Report it privately
through GitHub's ["Report a vulnerability"](../../security/advisories/new) form
on this repository.

> **Forking this template?** Replace this section with your own contact before you
> publish. Enable GitHub's private vulnerability reporting (Settings → Security) so
> the form above works for your repository, or add an address. `pnpm init:project
> --security-email you@example.com` does the latter.

Tell us what you found, how to reproduce it and what you think the impact is. You
should get an acknowledgement within a few days.

## What's built in

The security controls, their known limits and the production checklist are in
[docs/operations/security.md](docs/operations/security.md). The database side
(RLS, roles and session lifetime) is in
[docs/architecture/database-security.md](docs/architecture/database-security.md).

These settings matter most in production:

- `SUPABASE_SECRET_KEY`: server only, never `NEXT_PUBLIC_`.
- The `app_server` database password.
- `CLIENT_IP_HEADER` and `TRUSTED_PROXY_HOPS`: they decide which IP is used for
  rate limits and sent to Supabase Auth.
- Redis for rate limiting.
- The hosted-project checks in
  [Deployment](docs/operations/deployment.md#check-on-a-hosted-project).

## Supported versions

Only the latest commit on `main` gets security fixes.

# Security policy

## Reporting a vulnerability

Please **do not** open a public issue for security problems. Report them
privately through GitHub's
["Report a vulnerability"](../../security/advisories/new) form on this
repository, or email the maintainer listed in `package.json`.

Include what you found, how to reproduce it, and the impact you expect. You
will get an acknowledgement within a few days.

## What is built in

The controls this template ships with, their known limits and the production
checklist are in [docs/operations/security.md](docs/operations/security.md);
the database side (RLS, roles, session lifetime) is in
[docs/architecture/database-security.md](docs/architecture/database-security.md).

Settings you must get right in production: `SUPABASE_SECRET_KEY` (server only,
never `NEXT_PUBLIC_`), the `app_server` password, `CLIENT_IP_HEADER` and
`TRUSTED_PROXY_HOPS` (they decide the IP used for rate limits and sent to
Supabase Auth), Redis for rate limiting, and the hosted-project checks in
[Deployment](docs/operations/deployment.md#check-on-a-hosted-project).

## Supported versions

Only the latest commit on `main` receives security fixes.

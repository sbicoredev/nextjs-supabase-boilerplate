# Documentation

Documentation for the Next.js Supabase boilerplate: Supabase Auth, Postgres and
Storage behind a server-only Next.js app, with Drizzle ORM, RLS, next-safe-action,
Tailwind CSS 4 and shadcn/ui.

All pages are plain Markdown. Paths such as `src/server/actions/client.ts` are
relative to the repository root.

## Where to start

| You are...                                | Start here                                                                                                                                         |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| New and want it running                   | [Installation](getting-started/installation.md)                                                                                                    |
| Building a product on top of the template | [Project structure](getting-started/project-structure.md), then [Adding a feature](guides/adding-a-feature.md)                                     |
| Deploying it                              | [Deployment](operations/deployment.md), [Docker](operations/docker.md) and the [production checklist](operations/security.md#production-checklist) |
| Reviewing security                        | [Database security](architecture/database-security.md), [Security](operations/security.md)                                                         |
| Sending a pull request                    | [Development workflow](contributing/development-workflow.md)                                                                                       |

## Getting started

- [Installation](getting-started/installation.md): prerequisites, quick start,
  seeding, troubleshooting.
- [Project structure](getting-started/project-structure.md): what lives where.

## Architecture and concepts

- [Overview](architecture/overview.md): request lifecycle and layers.
- [Authentication](architecture/authentication.md): sign-up, codes, sign-in,
  password reset, sessions, OAuth.
- [Database security](architecture/database-security.md): roles, RLS, grants,
  private functions, session lifetime, storage policies, pgTAP.
- [Server actions](architecture/server-actions.md): client hierarchy, errors,
  authorization.
- [Rate limiting](architecture/rate-limiting.md): every limiter, fail mode and
  client IP resolution.
- [Data layer](architecture/data-layer.md): Drizzle, `withRls`, migrations,
  repository/service split.
- [Frontend](architecture/frontend.md): layouts, rendering, data fetching, state.

## Guides

- [Adding a feature](guides/adding-a-feature.md)
- [Database and migrations](guides/database-and-migrations.md)
- [OAuth providers](guides/oauth-providers.md)
- [Email](guides/email.md)
- [Roles and permissions](guides/roles-and-permissions.md)
- [Theming](guides/theming.md)
- [Testing](guides/testing.md)

## Reference

- [Environment variables](reference/environment-variables.md)
- [Scripts](reference/scripts.md)
- [Makefile](reference/makefile.md)
- [Routes and endpoints](reference/routes.md)
- [Server actions catalogue](reference/server-actions.md)
- [Database schema](reference/database-schema.md)
- [Configuration files](reference/configuration-files.md)

## Operations

- [Deployment](operations/deployment.md): hosted Supabase, proxies, and what to check by hand.
- [Docker](operations/docker.md)
- [CI/CD](operations/ci-cd.md)
- [Security](operations/security.md): controls, limits, production checklist.
- [Observability](operations/observability.md)

## Contributing

- [Development workflow](contributing/development-workflow.md)
- [Code conventions](contributing/code-conventions.md)
- [Writing docs](contributing/writing-docs.md)

## Related files in the repository root

- [`README.md`](../README.md), [`CONTRIBUTING.md`](../CONTRIBUTING.md), [`SECURITY.md`](../SECURITY.md)

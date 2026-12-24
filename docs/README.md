# Documentation

Docs for Startline, a Next.js starter built on Supabase Auth, Postgres and Storage
behind a server-only Next.js app, with Drizzle ORM, RLS, next-safe-action,
Tailwind CSS 4 and shadcn/ui.

Everything here is plain Markdown. Paths such as `src/server/actions/client.ts`
are relative to the repository root.

## Where to start

| You are...                                | Start here                                                                                                                                         |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Forked it and want it to be yours         | [Make it yours](getting-started/make-it-yours.md)                                                                                                  |
| New and want it running                   | [Installation](getting-started/installation.md)                                                                                                    |
| Building a product on top of the template | [Project structure](getting-started/project-structure.md), then [Adding a feature](guides/adding-a-feature.md)                                     |
| Deploying it                              | [Deployment](operations/deployment.md), [Docker](operations/docker.md) and the [production checklist](operations/security.md#production-checklist) |
| Reviewing security                        | [Database security](architecture/database-security.md), [Security](operations/security.md)                                                         |
| Sending a pull request                    | [Development workflow](contributing/development-workflow.md)                                                                                       |

## Getting started

- [Make it yours](getting-started/make-it-yours.md): `pnpm init:project`, site config,
  legal links, brand assets, a pre-launch checklist
- [Installation](getting-started/installation.md): prerequisites, quick start,
  seeding and troubleshooting.
- [Project structure](getting-started/project-structure.md): what lives where.

## Architecture and concepts

- [Overview](architecture/overview.md): the request lifecycle and the layers.
- [Authentication](architecture/authentication.md): sign-up, codes, sign-in,
  password reset, sessions and OAuth.
- [Database security](architecture/database-security.md): roles, RLS, grants,
  private functions, session lifetime, storage policies and pgTAP.
- [Dependency rules](architecture/dependency-rules.md): the layers, what may import what,
  and the conventions for forms, actions, reads and rate limits
- [Server actions](architecture/server-actions.md): the client hierarchy, errors
  and authorization.
- [Rate limiting](architecture/rate-limiting.md): every limiter, the fail mode and
  how the client IP is resolved.
- [Data layer](architecture/data-layer.md): Drizzle, `withRls`, migrations and the
  repository/service split.
- [Frontend](architecture/frontend.md): layouts, rendering, data fetching and
  state.

## Guides

- [Adding a feature](guides/adding-a-feature.md)
- [Database and migrations](guides/database-and-migrations.md)
- [OAuth providers](guides/oauth-providers.md)
- [Email](guides/email.md)
- [Roles and permissions](guides/roles-and-permissions.md)
- [Theming](guides/theming.md)
- [Forms](guides/forms.md)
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

- [Deployment](operations/deployment.md): hosted Supabase, proxies and what to
  check by hand.
- [Docker](operations/docker.md)
- [CI/CD](operations/ci-cd.md)
- [Security](operations/security.md): controls, limits and the production
  checklist.
- [Observability](operations/observability.md)

## Contributing

- [Development workflow](contributing/development-workflow.md)
- [Code conventions](contributing/code-conventions.md)
- [Writing docs](contributing/writing-docs.md)

## Related files in the repository root

- [`README.md`](../README.md), [`CONTRIBUTING.md`](../CONTRIBUTING.md) and
  [`SECURITY.md`](../SECURITY.md)

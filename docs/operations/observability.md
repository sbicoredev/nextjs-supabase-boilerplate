# Observability

The template doesn't bundle a monitoring vendor. It gives you single hook points, so
you can add one in a few minutes.

## Error reporting

`reportError(error, context?)` in `src/shared/lib/error-reporter.ts` is the one entry
point for errors.

```mermaid
flowchart LR
  A["Server actions<br/>handleServerError"] --> R
  RQ["onRequestError<br/>instrumentation.ts"] --> R
  RL["Rate limiting"] --> R
  DB["Database pool"] --> R
  O["Sessions, avatars,<br/>auth flows"] --> R
  EB["Error boundaries<br/>in the browser"] --> R
  R["reportError()"] --> D["Development:<br/>console.error"]
  R --> J["Other environments:<br/>JSON line on stderr"]
  R -.->|"you add"| T["Your error tracker"]
```

These are the callers:

| Caller                                                       | Context added                                                  |
| ------------------------------------------------------------ | -------------------------------------------------------------- |
| Server actions (`handleServerError`)                         | none; only for unexpected errors                               |
| `onRequestError` in `instrumentation.ts`                     | `scope: "request"`, `path`, `method`, `routePath`, `routeType` |
| Rate limiting (`src/server/rate-limit/check.ts`)             | `scope: "rate-limit"`, identifier                              |
| Database pool (`src/server/db/client.ts`)                    | `scope: "db-pool"` (error on an idle connection)               |
| Session helpers                                              | `scope: "session-device"`, `scope: "session-expiry"`           |
| Avatars                                                      | `scope: "avatar-upload"`, `scope: "avatar-cleanup"`            |
| Auth flows                                                   | `scope: "oauth-callback"`, `scope: "password-reset-request"`   |
| Error boundaries (`global-error.tsx`, dashboard `error.tsx`) | `boundary` and Next.js `digest`                                |

Error boundaries are Client Components, so for them `reportError` runs **in the
user's browser** and writes to the browser console, not to your server logs. The
`digest` lets you match a user's report to the server-side log entry for the same
error. To collect boundary errors centrally, you need a tracker that works in the
browser.

How it behaves:

- **Development:** `console.error("[ErrorReporter]", message, payload)`.
- **Other environments:** one JSON line on stderr:
  `{"timestamp","level":"error","message","stack", ...context}`. Log aggregators on
  most platforms parse that automatically.

### Plug in an error tracker

Edit the function. It's the only place you need to change:

```ts
import * as Sentry from "@sentry/nextjs";

export function reportError(error: unknown, context?: Record<string, unknown>) {
  Sentry.captureException(error, { extra: context });
  // keep the console output so logs still show the error
}
```

Then allow the vendor's ingest domain in the CSP `connect-src` (see
[Security](security.md#add-a-third-party-origin)) and add any DSN to the env schema
and docs.

## Logs

| Source        | Format                            | Example fields                                           |
| ------------- | --------------------------------- | -------------------------------------------------------- |
| Server action | JSON on stdout, one line per call | `level`, `scope: "action"`, `action`, `durationMs`, `ok` |
| Error         | JSON on stderr (production)       | see above                                                |
| Email         | `Email sent <message id>`         | no addresses or bodies                                   |

A few rules keep the logs safe:

- Never log action inputs or results (passwords, OTPs, emails).
- Never log recipient addresses or message bodies.
- Don't include credentials in `reportError` context.

## Health

`GET /api/health` is the readiness signal. It runs `select 1` as `app_server` and
returns `200` with `{"status":"ok"}` when the database answers, and `503` otherwise.
The Docker `HEALTHCHECK` calls it every 30 seconds. See
[Routes](../reference/routes.md#get-apihealth).

The endpoint is public and not rate limited, because monitors and orchestrators must
always be able to reach it. One probe result is shared for 5 seconds per instance, so
a flood of requests can't become a flood of queries. It doesn't check Supabase Auth
or Redis.

Suggested external monitors:

- An uptime check on `/api/health`.
- An alert on a rising count of `scope: "rate-limit"` errors. It means the Redis
  backend is failing, and with the default fail-closed policy users are being
  rejected.
- An alert on `scope: "db-pool"` and `scope: "session-expiry"` errors. They mean the
  database is unreachable or the session functions are failing.
- An alert on HTTP 429 and 503 rates from the proxy.

## Startup checks

Environment validation runs at boot and fails fast with a readable message. See
[Environment variables](../reference/environment-variables.md). There's no mailer
check, because Supabase sends the emails. Watch its Auth logs and your SMTP provider
instead.

## Metrics and tracing

These aren't included. Next.js supports OpenTelemetry through `instrumentation.ts`.
Add the SDK registration in a `register()` function in `src/instrumentation.ts`.

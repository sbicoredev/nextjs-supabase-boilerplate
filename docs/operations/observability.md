# Observability

The template does not bundle a monitoring vendor. It provides single hook points
so you can add one in minutes.

## Error reporting

`reportError(error, context?)` in `src/shared/lib/error-reporter.ts` is the one
entry point for errors. It is called by:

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
error. To collect boundary errors centrally you need a tracker that works in the
browser.

Behaviour:

- **Development**: `console.error("[ErrorReporter]", message, payload)`.
- **Other environments**: one JSON line on stderr:
  `{"timestamp","level":"error","message","stack", ...context}`, which log
  aggregators on most platforms parse automatically.

### Plug in an error tracker

Edit the function. It is the only place to change:

```ts
import * as Sentry from "@sentry/nextjs";

export function reportError(error: unknown, context?: Record<string, unknown>) {
  Sentry.captureException(error, { extra: context });
  // keep the console output so logs still show the error
}
```

Then allow the vendor's ingest domain in the CSP `connect-src`
(see [Security](security.md#add-a-third-party-origin)) and add any DSN to the env
schema and docs.

## Logs

| Source        | Format                            | Example fields                                           |
| ------------- | --------------------------------- | -------------------------------------------------------- |
| Server action | JSON on stdout, one line per call | `level`, `scope: "action"`, `action`, `durationMs`, `ok` |
| Error         | JSON on stderr (production)       | see above                                                |
| Email         | `Email sent <message id>`         | no addresses or bodies                                   |

Rules that keep logs safe:

- Never log action inputs or results (passwords, OTPs, emails).
- Never log recipient addresses or message bodies.
- Do not include credentials in `reportError` context.

## Health

`GET /api/health` is the readiness signal: `200` with `{"status":"ok"}` when the
database answers, `503` otherwise. The Docker `HEALTHCHECK` calls it every 30
seconds. See [Routes](../reference/routes.md#get-apihealth).

Suggested external monitors:

- Uptime check on `/api/health`.
- Alert on a rising count of `scope: "rate-limit"` errors: the Redis backend is
  failing, and with the default fail-closed policy users are being rejected.
- Alert on `scope: "db-pool"` and `scope: "session-expiry"` errors: the database is unreachable or the session functions are failing.
- Alert on HTTP 429 and 503 rates from the proxy.

## Startup checks

Environment validation runs at boot and fails fast with a readable message. See
[Environment variables](../reference/environment-variables.md). There is no
mailer check: Supabase sends the emails, so watch its Auth logs and your SMTP
provider instead.

## Health endpoint

`/api/health` runs `select 1` as `app_server` and returns `200` with
`{"status":"ok"}` or `503`. It is public and not rate limited (monitors and
orchestrators must always reach it), so one probe result is shared for 5 seconds
per instance: a flood of requests cannot become a flood of queries. It does not
check Supabase Auth or Redis.

## Metrics and tracing

Not included. Next.js supports OpenTelemetry through `instrumentation.ts`; add the
SDK registration in a `register()` function in `src/instrumentation.ts`.

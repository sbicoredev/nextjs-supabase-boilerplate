import type { Instrumentation } from "next";

import { reportError } from "~/lib/error-reporter";

/**
 * Next.js calls this for every uncaught server-side error (RSC render,
 * route handlers, Server Actions, proxy). Routing it through reportError
 * keeps a single place to plug in Sentry/Datadog/etc.
 */
export const onRequestError: Instrumentation.onRequestError = (
  error,
  request,
  context
) => {
  reportError(error, {
    scope: "request",
    path: request.path,
    method: request.method,
    routePath: context.routePath,
    routeType: context.routeType,
  });
};

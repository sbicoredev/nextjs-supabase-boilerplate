import "server-only";

import { getCurrentSession } from "~/server/auth/get-current-session";
import { getIP } from "~/server/get-ip";
import { rateLimitResponse } from "~/server/rate-limit/enforce";

type Session = NonNullable<Awaited<ReturnType<typeof getCurrentSession>>>;
type Args<TCtx> = { request: Request; ctx: TCtx };

type Options<TCtx> = {
  /** Cheap checks (e.g. path validation) that run before any limit or lookup. */
  precheck?: (args: Args<TCtx>) => Response | null | Promise<Response | null>;
  /** The answer when `auth: "required"` and nobody is signed in. Default: 401. */
  unauthenticated?: () => Response;
};

const UNAUTHORIZED = () => privateJson({ error: "Unauthorized" }, 401);

/** JSON that must never be stored by a shared cache. */
export function privateJson(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

/**
 * Wraps a route handler that the proxy does not cover (it skips `/api`) with
 * the standard sequence: per-IP limit, session lookup, per-user limit, handler.
 * Each request costs a session check and a database query, so every handler
 * gets the same protection instead of its own copy of it.
 *
 *   export const GET = apiRoute({ auth: "required" }, async ({ session }) =>
 *     privateJson(await listSomething(session.claims)));
 */
export function apiRoute<TCtx = unknown>(
  options: Options<TCtx> & { auth: "required" },
  handler: (args: Args<TCtx> & { session: Session }) => Promise<Response>
): (request: Request, ctx: TCtx) => Promise<Response>;
export function apiRoute<TCtx = unknown>(
  options: Options<TCtx> & { auth: "optional" },
  handler: (args: Args<TCtx> & { session: Session | null }) => Promise<Response>
): (request: Request, ctx: TCtx) => Promise<Response>;
export function apiRoute<TCtx>(
  options: Options<TCtx> & { auth: "required" | "optional" },
  handler:
    | ((args: Args<TCtx> & { session: Session }) => Promise<Response>)
    | ((args: Args<TCtx> & { session: Session | null }) => Promise<Response>)
) {
  return async (request: Request, ctx: TCtx): Promise<Response> => {
    const early = await options.precheck?.({ request, ctx });
    if (early) {
      return early;
    }
    const byIp = await rateLimitResponse("api", `ip:${await getIP()}`);
    if (byIp) {
      return byIp;
    }
    const session = await getCurrentSession();
    if (!session) {
      return options.auth === "required"
        ? (options.unauthenticated ?? UNAUTHORIZED)()
        : (
            handler as (
              args: Args<TCtx> & { session: Session | null }
            ) => Promise<Response>
          )({ request, ctx, session: null });
    }
    const byUser = await rateLimitResponse("api", `user:${session.user.id}`);
    if (byUser) {
      return byUser;
    }
    return handler({ request, ctx, session });
  };
}

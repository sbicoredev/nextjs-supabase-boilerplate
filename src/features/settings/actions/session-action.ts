"use server";

import { rateLimitedAuthenticatedAction } from "~/server/actions/client";

import { sessionIdSchema } from "../schemas/session-schema";
import { revokeOtherSessions, revokeSession } from "../server/session-service";

export const revokeSessionAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "revokeSessionAction" })
  .inputSchema(sessionIdSchema)
  .action(
    async ({ parsedInput, ctx }) => await revokeSession(parsedInput, ctx.claims)
  );

export const revokeOtherSessionsAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "revokeOtherSessionsAction" })
  .action(async () => await revokeOtherSessions());

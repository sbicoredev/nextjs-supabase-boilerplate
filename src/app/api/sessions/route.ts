import { listSessions } from "~/features/settings/server/session-service";
import { apiRoute, privateJson } from "~/server/api/api-route";

/** The signed-in user's devices (read-only; revoking is a Server Action). */
export const GET = apiRoute({ auth: "required" }, async ({ session }) =>
  privateJson(await listSessions(session.claims))
);

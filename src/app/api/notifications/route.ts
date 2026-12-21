import { getNotificationSummary } from "~/features/notification/server/notification-service";
import { apiRoute, privateJson } from "~/server/api/api-route";

/** Polled by the notification bell (read-only; changes are Server Actions). */
export const GET = apiRoute({ auth: "required" }, async ({ session }) =>
  privateJson(await getNotificationSummary(session.claims))
);

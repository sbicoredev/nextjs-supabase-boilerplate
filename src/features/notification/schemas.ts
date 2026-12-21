import { z } from "zod";

import { NOTIFICATION_CHANNELS } from "~/domain/notification";

export const notificationIdSchema = z.object({
  id: z.uuid(),
});
export type NotificationIdInput = z.infer<typeof notificationIdSchema>;

// No `userId` field anywhere: it always comes from `ctx.user.id`.
export const updatePreferencesSchema = z.object({
  type: z.enum(NOTIFICATION_CHANNELS, {
    error: "You need to select a notification type.",
  }),
  mobile: z.boolean(),
  communicationEmails: z.boolean(),
  socialEmails: z.boolean(),
  marketingEmails: z.boolean(),
});
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;

"use server";

import { revalidatePath } from "next/cache";

import { rateLimitedAuthenticatedAction } from "~/server/actions/client";

import { notificationIdSchema, updatePreferencesSchema } from "../schemas";
import {
  deleteNotification,
  getNotificationSummary,
  markAllNotificationsRead,
  markNotificationRead,
  updatePreferences,
} from "../server/notification-service";

export const listNotificationsAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "listNotificationsAction" })
  .action(async ({ ctx }) => getNotificationSummary(ctx.claims));

export const markNotificationReadAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "markNotificationReadAction" })
  .inputSchema(notificationIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    await markNotificationRead(ctx.claims, parsedInput.id);
  });

export const markAllNotificationsReadAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "markAllNotificationsReadAction" })
  .action(async ({ ctx }) => {
    await markAllNotificationsRead(ctx.claims);
  });

export const deleteNotificationAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "deleteNotificationAction" })
  .inputSchema(notificationIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    await deleteNotification(ctx.claims, parsedInput.id);
  });

export const updatePreferencesAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "updatePreferencesAction" })
  .inputSchema(updatePreferencesSchema)
  .action(async ({ parsedInput, ctx }) => {
    const preferences = await updatePreferences(ctx.claims, parsedInput);
    revalidatePath("/dashboard/settings/notification");
    return preferences;
  });

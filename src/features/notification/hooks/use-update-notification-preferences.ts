"use client";

import { useServerAction } from "~/hooks/use-server-action";

import { updatePreferencesAction } from "../actions/notification-action";

export const useUpdateNotificationPreferences = () =>
  useServerAction(updatePreferencesAction, {
    toastErrors: false,
    successMessage: "Preferences saved.",
  });

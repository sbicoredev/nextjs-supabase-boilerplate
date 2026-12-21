"use client";

import { QUERY_KEYS } from "~/constants/query-keys";
import { useServerAction } from "~/hooks/use-server-action";

import { updateProfileAction } from "../actions/profile-action";

export const useUpdateProfile = () =>
  useServerAction(updateProfileAction, {
    toastErrors: false,
    successMessage: "Profile updated.",
    invalidate: [QUERY_KEYS.session],
  });

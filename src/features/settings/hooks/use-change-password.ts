"use client";

import { useServerAction } from "~/hooks/use-server-action";

import { changePasswordAction } from "../actions/profile-action";

export const useChangePassword = () =>
  useServerAction(changePasswordAction, {
    toastErrors: false,
    successMessage: "Password updated.",
  });

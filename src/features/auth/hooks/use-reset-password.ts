"use client";

import { useServerAction } from "~/hooks/use-server-action";

import { resetPasswordAction } from "../actions/auth-action";

export const useResetPassword = () =>
  useServerAction(resetPasswordAction, { toastErrors: false });

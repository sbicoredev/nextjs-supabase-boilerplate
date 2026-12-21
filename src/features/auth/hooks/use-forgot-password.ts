"use client";

import { useServerAction } from "~/hooks/use-server-action";

import { requestPasswordResetOtpAction } from "../actions/auth-action";

export const useForgotPassword = () =>
  useServerAction(requestPasswordResetOtpAction, { toastErrors: false });

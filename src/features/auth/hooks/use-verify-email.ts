"use client";

import { useServerAction } from "~/hooks/use-server-action";

import { verifyEmailOtpAction } from "../actions/auth-action";

export const useVerifyEmail = () =>
  useServerAction(verifyEmailOtpAction, { toastErrors: false });

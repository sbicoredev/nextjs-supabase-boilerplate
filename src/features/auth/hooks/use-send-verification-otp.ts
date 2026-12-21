"use client";

import { useServerAction } from "~/hooks/use-server-action";

import { sendVerificationOtpAction } from "../actions/auth-action";

export const useSendVerificationOTP = () =>
  useServerAction(sendVerificationOtpAction, {
    successMessage: "A new code is on its way.",
  });

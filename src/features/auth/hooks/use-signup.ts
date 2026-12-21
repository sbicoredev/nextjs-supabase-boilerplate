"use client";

import { useServerAction } from "~/hooks/use-server-action";

import { signUpWithPasswordAction } from "../actions/auth-action";

export const useSignUp = () =>
  useServerAction(signUpWithPasswordAction, { toastErrors: false });

"use client";

import { useServerAction } from "~/hooks/use-server-action";

import {
  confirmEmailCodeAction,
  requestEmailChangeAction,
} from "../actions/profile-action";

export const useRequestEmailChange = () =>
  useServerAction(requestEmailChangeAction, { toastErrors: false });

export const useConfirmEmailCode = () =>
  useServerAction(confirmEmailCodeAction, { toastErrors: false });

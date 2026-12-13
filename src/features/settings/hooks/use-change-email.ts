"use client";

import { useMutation } from "@tanstack/react-query";

import {
  confirmEmailCodeAction,
  requestEmailChangeAction,
} from "../actions/profile-action";
import type {
  ConfirmEmailCodeInput,
  RequestEmailChangeInput,
} from "../schemas/profile-schema";

export const useRequestEmailChange = () =>
  useMutation({
    mutationFn: (input: RequestEmailChangeInput) =>
      requestEmailChangeAction(input),
  });

export const useConfirmEmailCode = () =>
  useMutation({
    mutationFn: (input: ConfirmEmailCodeInput) => confirmEmailCodeAction(input),
  });

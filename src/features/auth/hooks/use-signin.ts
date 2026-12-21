"use client";

import { useSearchParams } from "next/navigation";

import { CALLBACK_QUERY_NAME } from "~/constants/auth";
import { useServerAction } from "~/hooks/use-server-action";

import { signInWithPasswordAction } from "../actions/auth-action";
import type { SignInInput } from "../schemas";

export const useSignIn = () => {
  const searchParams = useSearchParams();
  return useServerAction(
    (input: SignInInput) =>
      signInWithPasswordAction.bind(
        null,
        searchParams.get(CALLBACK_QUERY_NAME) ?? undefined
      )(input),
    { toastErrors: false }
  );
};

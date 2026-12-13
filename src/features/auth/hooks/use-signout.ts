"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { getQueryClient } from "~/lib/query-client";

import { signOutAction } from "../actions/auth-action";

export const useSignOut = (redirectTo = "/") => {
  const router = useRouter();

  return useMutation({
    mutationFn: async () => {
      const result = await signOutAction();
      if (result?.serverError) {
        throw new Error(result.serverError);
      }
    },
    onSuccess: () => {
      getQueryClient().clear();
      router.push(redirectTo);
      router.refresh();
    },
  });
};

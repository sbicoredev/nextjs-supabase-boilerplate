"use client";

import { useRouter } from "next/navigation";

import { useServerAction } from "~/hooks/use-server-action";
import { getQueryClient } from "~/lib/query-client";

import { signOutAction } from "../actions/auth-action";

export const useSignOut = (redirectTo = "/") => {
  const router = useRouter();
  return useServerAction(() => signOutAction(), {
    onSuccess: () => {
      getQueryClient().clear();
      router.push(redirectTo);
      router.refresh();
    },
  });
};

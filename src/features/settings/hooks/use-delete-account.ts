"use client";

import { useRouter } from "next/navigation";

import { AUTH_REDIRECT_PATHS } from "~/constants/auth";
import { useServerAction } from "~/hooks/use-server-action";
import { getQueryClient } from "~/lib/query-client";

import { deleteAccountAction } from "../actions/profile-action";

export const useDeleteAccount = () => {
  const router = useRouter();
  return useServerAction(deleteAccountAction, {
    toastErrors: false,
    successMessage: "Account deleted.",
    onSuccess: () => {
      // The session cookie is already cleared server-side; drop everything
      // cached for this user and leave the (now unauthorized) dashboard.
      getQueryClient().clear();
      router.replace(AUTH_REDIRECT_PATHS.afterSignOut);
      router.refresh();
    },
  });
};

"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { toast } from "~/components/ui/toast";
import { AUTH_REDIRECT_PATHS } from "~/constants/auth";
import { getQueryClient } from "~/lib/query-client";

import { deleteAccountAction } from "../actions/profile-action";
import type { DeleteAccountInput } from "../schemas/profile-schema";

export const useDeleteAccount = () => {
  const router = useRouter();
  return useMutation({
    mutationFn: (input: DeleteAccountInput) => deleteAccountAction(input),
    onSuccess: (result) => {
      if (result?.serverError || result?.validationErrors) {
        return;
      }
      toast.add({ type: "success", description: "Account deleted." });
      // The session cookie is already cleared server-side; drop everything
      // cached for this user and leave the (now unauthorized) dashboard.
      getQueryClient().clear();
      router.replace(AUTH_REDIRECT_PATHS.afterSignOut);
      router.refresh();
    },
  });
};

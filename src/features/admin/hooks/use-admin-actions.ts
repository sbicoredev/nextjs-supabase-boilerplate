"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { toast } from "~/components/ui/toast";

import {
  banUserAction,
  removeUserAction,
  revokeUserSessionsAction,
  setUserRoleAction,
  unbanUserAction,
} from "../actions/admin-action";

type Result = { serverError?: string; validationErrors?: unknown } | undefined;

/** Runs an admin action, toasts the outcome and refreshes the server-rendered
 * user list. Server errors arrive as data (next-safe-action), not exceptions. */
function useAdminMutation<TVars>(
  run: (vars: TVars) => Promise<Result>,
  successMessage: string
) {
  const router = useRouter();
  return useMutation({
    mutationFn: run,
    onSuccess: (result) => {
      if (result?.serverError) {
        toast.add({ type: "error", description: result.serverError });
        return;
      }
      if (result?.validationErrors) {
        toast.add({ type: "error", description: "Invalid input." });
        return;
      }
      toast.add({ type: "success", description: successMessage });
      router.refresh();
    },
  });
}

export const useSetUserRole = () =>
  useAdminMutation(
    (vars: { userId: string; role: "admin" | "user" }) =>
      setUserRoleAction(vars),
    "Role updated."
  );

export const useBanUser = () =>
  useAdminMutation(
    (vars: { userId: string; reason?: string; days?: number }) =>
      banUserAction(vars),
    "User banned."
  );

export const useUnbanUser = () =>
  useAdminMutation(
    (vars: { userId: string }) => unbanUserAction(vars),
    "User unbanned."
  );

export const useRemoveUser = () =>
  useAdminMutation(
    (vars: { userId: string }) => removeUserAction(vars),
    "User deleted."
  );

export const useRevokeUserSessions = () =>
  useAdminMutation(
    (vars: { userId: string }) => revokeUserSessionsAction(vars),
    "Sessions revoked."
  );

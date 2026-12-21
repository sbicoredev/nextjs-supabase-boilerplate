"use client";

import type { UserRole } from "~/domain/auth";
import { useServerAction } from "~/hooks/use-server-action";
import type { ActionResult } from "~/utils/action-result";

import {
  banUserAction,
  removeUserAction,
  revokeUserSessionsAction,
  setUserRoleAction,
  unbanUserAction,
} from "../actions/admin-action";

/** Runs an admin action, toasts the outcome and refreshes the server-rendered user list. */
const useAdminAction = <TInput, TResult extends ActionResult>(
  action: (input: TInput) => Promise<TResult>,
  successMessage: string
) => useServerAction(action, { successMessage, refresh: true });

export const useSetUserRole = () =>
  useAdminAction(
    (vars: { userId: string; role: UserRole }) => setUserRoleAction(vars),
    "Role updated."
  );

export const useBanUser = () =>
  useAdminAction(
    (vars: { userId: string; reason?: string; days?: number }) =>
      banUserAction(vars),
    "User banned."
  );

export const useUnbanUser = () =>
  useAdminAction(
    (vars: { userId: string }) => unbanUserAction(vars),
    "User unbanned."
  );

export const useRemoveUser = () =>
  useAdminAction(
    (vars: { userId: string }) => removeUserAction(vars),
    "User deleted."
  );

export const useRevokeUserSessions = () =>
  useAdminAction(
    (vars: { userId: string }) => revokeUserSessionsAction(vars),
    "Sessions revoked."
  );

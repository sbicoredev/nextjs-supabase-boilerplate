"use server";

import { ActionError } from "~/server/actions/action-error";
import { adminAction } from "~/server/actions/client";

import { banUserSchema, setRoleSchema, userIdSchema } from "../schemas";
import {
  banUser,
  removeUser,
  revokeUserSessions,
  setUserRole,
  unbanUser,
} from "../server/admin-service";

/** Admins can't turn their own account against themselves by accident. */
function assertNotSelf(targetId: string, selfId: string) {
  if (targetId === selfId) {
    throw new ActionError("You can't do this to your own account.");
  }
}

export const setUserRoleAction = adminAction
  .metadata({ actionName: "setUserRoleAction" })
  .inputSchema(setRoleSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertNotSelf(parsedInput.userId, ctx.user.id);
    await setUserRole(parsedInput, ctx.claims);
  });

export const banUserAction = adminAction
  .metadata({ actionName: "banUserAction" })
  .inputSchema(banUserSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertNotSelf(parsedInput.userId, ctx.user.id);
    await banUser(parsedInput, ctx.claims);
  });

export const unbanUserAction = adminAction
  .metadata({ actionName: "unbanUserAction" })
  .inputSchema(userIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertNotSelf(parsedInput.userId, ctx.user.id);
    await unbanUser(parsedInput, ctx.claims);
  });

export const removeUserAction = adminAction
  .metadata({ actionName: "removeUserAction" })
  .inputSchema(userIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertNotSelf(parsedInput.userId, ctx.user.id);
    await removeUser(parsedInput, ctx.claims);
  });

export const revokeUserSessionsAction = adminAction
  .metadata({ actionName: "revokeUserSessionsAction" })
  .inputSchema(userIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertNotSelf(parsedInput.userId, ctx.user.id);
    await revokeUserSessions(parsedInput, ctx.claims);
  });

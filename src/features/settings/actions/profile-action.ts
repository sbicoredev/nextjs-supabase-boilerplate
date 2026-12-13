"use server";

import { revalidatePath } from "next/cache";
import z from "zod";

import { rateLimitedAuthenticatedAction } from "~/server/actions/client";
import { clearOtpAttempts, limitOtpAttempts } from "~/server/rate-limit/otp";
import { setAvatar } from "~/server/storage/avatars";

import {
  confirmEmailCodeSchema,
  deleteAccountSchema,
  requestEmailChangeSchema,
  updatePasswordSchema,
  updateProfileSchema,
} from "../schemas/profile-schema";
import {
  changePassword,
  confirmEmailCode,
  deleteAccount,
  requestEmailChange,
  updateProfile,
} from "../server/profile-service";

export const updateProfileAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "updateProfileAction" })
  .inputSchema(updateProfileSchema)
  .action(async ({ parsedInput, ctx }) => {
    await updateProfile(parsedInput, ctx.claims);
    revalidatePath("/dashboard", "layout");
  });

export const uploadAvatarAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "uploadAvatarAction" })
  .inputSchema(z.instanceof(FormData))
  .action(async ({ parsedInput, ctx }) => {
    const file = parsedInput.get("file");
    // Size and content are checked in setAvatar.
    await setAvatar(ctx.claims, file instanceof File ? file : null);
    revalidatePath("/dashboard", "layout");
  });

export const removeAvatarAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "removeAvatarAction" })
  .action(async ({ ctx }) => {
    await setAvatar(ctx.claims, null);
    revalidatePath("/dashboard", "layout");
  });

export const changePasswordAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "changePasswordAction" })
  .inputSchema(updatePasswordSchema)
  .action(
    async ({ parsedInput, ctx }) => await changePassword(parsedInput, ctx.user)
  );

export const deleteAccountAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "deleteAccountAction" })
  .inputSchema(deleteAccountSchema)
  .action(
    async ({ parsedInput, ctx }) => await deleteAccount(parsedInput, ctx.claims)
  );

export const requestEmailChangeAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "requestEmailChangeAction" })
  .inputSchema(requestEmailChangeSchema)
  .action(async ({ parsedInput }) => await requestEmailChange(parsedInput));

export const confirmEmailCodeAction = rateLimitedAuthenticatedAction
  .metadata({ actionName: "confirmEmailCodeAction" })
  .inputSchema(confirmEmailCodeSchema)
  .action(async ({ parsedInput, ctx }) => {
    await limitOtpAttempts(ctx.user.email);
    await confirmEmailCode(parsedInput, ctx.user.email);
    await clearOtpAttempts(ctx.user.email);
    revalidatePath("/dashboard", "layout");
  });

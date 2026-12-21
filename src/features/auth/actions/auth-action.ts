"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import z from "zod";

import { authConfig } from "~/configs/auth-config";
import {
  AUTH_REDIRECT_PATHS,
  EMAIL_OTP_COOKIE,
  OAUTH_PROVIDERS,
  SIGNUP_EMAIL_COOKIE,
} from "~/constants/auth";
import { ActionError } from "~/server/actions/action-error";
import {
  authRoutesActionClient,
  rateLimitedPublicAction,
} from "~/server/actions/client";
import { clearOtpAttempts, limitOtpAttempts } from "~/server/rate-limit/otp";
import { getSafeRedirectPath } from "~/utils/safe-redirect";

import {
  forgotPasswordSchema,
  resetPasswordSchema,
  sendVerificationOtpSchema,
  signInSchema,
  signUpSchema,
  verifyEmailSchema,
} from "../schemas";
import {
  getOAuthUrl,
  requestPasswordResetOtp,
  resetPassword,
  sendVerificationOtp,
  signInWithPassword,
  signOut,
  signUpWithPassword,
  verifyEmailOtp,
} from "../server/auth-service";
import { flowCookieOptions } from "../server/cookies";

export const signInWithPasswordAction = authRoutesActionClient
  .metadata({ actionName: "signInWithPasswordAction" })
  .bindArgsSchemas([z.string().optional()])
  .inputSchema(signInSchema)
  .action(async ({ parsedInput, bindArgsParsedInputs: [redirectTo] }) => {
    const cs = await cookies();
    const { verificationRequired } = await signInWithPassword(parsedInput);
    if (verificationRequired) {
      await sendVerificationOtp({ email: parsedInput.email });
      cs.set(SIGNUP_EMAIL_COOKIE, parsedInput.email, flowCookieOptions);
      redirect(AUTH_REDIRECT_PATHS.afterSignUp);
    }
    cs.delete(SIGNUP_EMAIL_COOKIE);
    redirect(getSafeRedirectPath(redirectTo, AUTH_REDIRECT_PATHS.afterSignIn));
  });

export const signUpWithPasswordAction = authRoutesActionClient
  .metadata({ actionName: "signUpWithPasswordAction" })
  .inputSchema(signUpSchema)
  .action(async ({ parsedInput }) => {
    if (!authConfig.enableSignUp) {
      throw new ActionError("Sign-up is currently disabled.");
    }
    await signUpWithPassword(parsedInput);
    (await cookies()).set(
      SIGNUP_EMAIL_COOKIE,
      parsedInput.email,
      flowCookieOptions
    );
    redirect(AUTH_REDIRECT_PATHS.afterSignUp);
  });

export const verifyEmailOtpAction = authRoutesActionClient
  .metadata({ actionName: "verifyEmailOtpAction" })
  .inputSchema(verifyEmailSchema)
  .action(async ({ parsedInput }) => {
    await limitOtpAttempts(parsedInput.email);
    await verifyEmailOtp(parsedInput);
    await clearOtpAttempts(parsedInput.email);
    redirect(AUTH_REDIRECT_PATHS.afterEmailVerified);
  });

export const sendVerificationOtpAction = authRoutesActionClient
  .metadata({ actionName: "sendVerificationOtpAction" })
  .inputSchema(sendVerificationOtpSchema)
  .action(async ({ parsedInput }) => sendVerificationOtp(parsedInput));

export const requestPasswordResetOtpAction = authRoutesActionClient
  .metadata({ actionName: "requestPasswordResetOtpAction" })
  .inputSchema(forgotPasswordSchema)
  .action(async ({ parsedInput }) => {
    await requestPasswordResetOtp(parsedInput);
    (await cookies()).set(
      EMAIL_OTP_COOKIE,
      parsedInput.email,
      flowCookieOptions
    );
    redirect(AUTH_REDIRECT_PATHS.afterRequestResetPass);
  });

export const resetPasswordAction = authRoutesActionClient
  .metadata({ actionName: "resetPasswordAction" })
  .inputSchema(resetPasswordSchema)
  .action(async ({ parsedInput }) => {
    await limitOtpAttempts(parsedInput.email);
    await resetPassword(parsedInput);
    await clearOtpAttempts(parsedInput.email);
    (await cookies()).delete(EMAIL_OTP_COOKIE);
    redirect(AUTH_REDIRECT_PATHS.afterPassReset);
  });

export const signOutAction = rateLimitedPublicAction
  .metadata({ actionName: "signOutAction" })
  .action(async () => {
    await signOut();
  });

export const oauthSignInAction = authRoutesActionClient
  .metadata({ actionName: "oauthSignInAction" })
  .inputSchema(
    z.object({
      provider: z.enum(OAUTH_PROVIDERS),
      redirectTo: z.string().max(2000).optional(),
    })
  )
  .action(async ({ parsedInput: { provider, redirectTo } }) => {
    if (!authConfig.enabledOAuthProviders.includes(provider)) {
      throw new ActionError("That sign-in method is not enabled.");
    }
    redirect(
      await getOAuthUrl(
        provider,
        getSafeRedirectPath(redirectTo, AUTH_REDIRECT_PATHS.afterSignIn)
      )
    );
  });

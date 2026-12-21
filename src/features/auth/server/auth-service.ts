import "server-only";

import type { OAuthProvider } from "~/constants/auth";
import { clientEnv } from "~/env/client";
import { reportError } from "~/lib/error-reporter";
import { recordSessionDevice } from "~/server/auth/record-device";
import {
  createAuthClient,
  createSessionClient,
} from "~/server/supabase/clients";

import type {
  ForgotPasswordInput,
  ResetPasswordInput,
  SendVerificationOtpInput,
  SignInInput,
  SignUpInput,
  VerifyEmailInput,
} from "../schemas";

export async function signInWithPassword({ email, password }: SignInInput) {
  const supabase = await createAuthClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error?.code === "email_not_confirmed") {
    return { verificationRequired: true };
  }
  if (error) {
    throw error;
  }
  await recordSessionDevice(supabase, data.session.access_token);
  return { verificationRequired: false };
}

export async function signUpWithPassword({
  name,
  email,
  password,
}: SignUpInput) {
  const supabase = await createAuthClient();
  // For an address that already has an account Supabase returns a look-alike
  // success and sends nothing, so sign-up can't be used to probe for users.
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { name } },
  });
  if (error) {
    throw error;
  }
}

export async function verifyEmailOtp({ email, otp }: VerifyEmailInput) {
  const supabase = await createAuthClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token: otp,
    type: "email",
  });
  if (error) {
    throw error;
  }
  if (data.session) {
    await recordSessionDevice(supabase, data.session.access_token);
  }
}

export async function sendVerificationOtp({ email }: SendVerificationOtpInput) {
  const supabase = await createAuthClient();
  const { error } = await supabase.auth.resend({ type: "signup", email });
  if (error) {
    throw error;
  }
}

export async function requestPasswordResetOtp({ email }: ForgotPasswordInput) {
  const supabase = await createAuthClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  // Same answer whatever happens: a per-address error would reveal accounts.
  if (error) {
    reportError(error, { scope: "password-reset-request" });
  }
}

export async function resetPassword({
  email,
  otp,
  password,
}: ResetPasswordInput) {
  const supabase = await createAuthClient();
  const verified = await supabase.auth.verifyOtp({
    email,
    token: otp,
    type: "recovery",
  });
  if (verified.error) {
    throw verified.error;
  }
  const { error } = await supabase.auth.updateUser({ password });
  // The code signed us in. End every session on success; only this temporary
  // one on failure.
  await supabase.auth.signOut({ scope: error ? "local" : "global" });
  if (error) {
    throw error;
  }
}

export async function signOut() {
  const supabase = await createSessionClient();
  await supabase.auth.signOut({ scope: "local" });
}

/** Returns the provider URL to send the browser to (PKCE flow). */
export async function getOAuthUrl(provider: OAuthProvider, nextPath: string) {
  const supabase = await createSessionClient();
  const redirectTo = new URL("/auth/callback", clientEnv.NEXT_PUBLIC_APP_URL);
  redirectTo.searchParams.set("next", nextPath);
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: redirectTo.toString(),
      skipBrowserRedirect: true,
      ...(provider === "google" && {
        queryParams: { prompt: "select_account" },
      }),
    },
  });
  if (error) {
    throw error;
  }
  return data.url;
}

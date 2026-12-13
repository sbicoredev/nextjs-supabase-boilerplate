import "server-only";

import type { JwtPayload } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";

import { ErrorMessage } from "~/constants/error-message";
import { serverEnv } from "~/env/server";
import { profiles } from "~/features/auth/server/db-schema";
import { ActionError } from "~/server/actions/action-error";
import { recordSessionDevice } from "~/server/auth/record-device";
import { withRls } from "~/server/db/client";
import { checkRateLimit } from "~/server/rate-limit/check";
import { getPasswordAttemptRateLimit } from "~/server/rate-limit/policies";
import { removeAllAvatars } from "~/server/storage/avatars";
import { createAdminClient, createAuthClient } from "~/server/supabase/clients";

import type {
  ConfirmEmailCodeInput,
  DeleteAccountInput,
  RequestEmailChangeInput,
  UpdatePasswordInput,
  UpdateProfileInput,
} from "../schemas/profile-schema";

/** How recently an account without a password must have signed in to delete. */
const FRESH_SIGN_IN_SECONDS = 24 * 60 * 60;

export async function updateProfile(
  input: UpdateProfileInput,
  claims: JwtPayload
) {
  await withRls(claims, (tx) =>
    tx
      .update(profiles)
      .set({ name: input.name })
      .where(eq(profiles.id, claims.sub))
  );
}

/** Proves the person at the keyboard knows the password, not just has a cookie. */
async function reauthenticate(userId: string, email: string, password: string) {
  // Whoever holds the session cookie gets a few guesses, not unlimited ones.
  if (serverEnv.RATE_LIMIT_ENABLED) {
    const outcome = await checkRateLimit(getPasswordAttemptRateLimit(), userId);
    if (!outcome.ok) {
      throw new ActionError(ErrorMessage.rateLimit.tooManyRequest);
    }
  }
  const supabase = await createAuthClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error?.code === "invalid_credentials") {
    throw new ActionError("Your current password is incorrect.");
  }
  if (error) {
    throw error;
  }
  await recordSessionDevice(supabase, data.session.access_token);
  return supabase;
}

export async function changePassword(
  { currentPassword, newPassword }: UpdatePasswordInput,
  user: { id: string; email: string }
) {
  // Supabase only enforces `current_password` on password sessions (not OTP
  // ones), so verify it ourselves first; that also yields a password session.
  const supabase = await reauthenticate(user.id, user.email, currentPassword);
  const { error } = await supabase.auth.updateUser({
    password: newPassword,
    current_password: currentPassword,
  });
  if (error) {
    throw error;
  }
  // Supabase does NOT end other sessions on a password change.
  const revoked = await supabase.auth.signOut({ scope: "others" });
  if (revoked.error) {
    throw revoked.error;
  }
}

export async function deleteAccount(
  { password }: DeleteAccountInput,
  claims: JwtPayload
) {
  const supabase = await createAuthClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    throw error;
  }
  const { user } = data;
  const hasPassword = user.identities?.some((i) => i.provider === "email");

  if (hasPassword) {
    if (!password) {
      throw new ActionError("Enter your password to delete your account.");
    }
    await reauthenticate(user.id, user.email ?? "", password);
  } else {
    const [method] = claims.amr ?? [];
    const signedInAt = typeof method === "object" ? method.timestamp : 0;
    if (Date.now() / 1000 - signedInAt > FRESH_SIGN_IN_SECONDS) {
      throw new ActionError("Please sign in again, then delete your account.");
    }
  }

  await removeAllAvatars(user.id);
  const removed = await createAdminClient().auth.admin.deleteUser(user.id);
  if (removed.error) {
    throw removed.error;
  }
  await supabase.auth.signOut({ scope: "local" });
}

/**
 * With "secure email change" on, Supabase sends one code to the current address
 * and another to the new one, and changes nothing until both are confirmed.
 */
export async function requestEmailChange({
  newEmail,
}: RequestEmailChangeInput) {
  const supabase = await createAuthClient();
  const { error } = await supabase.auth.updateUser({ email: newEmail });
  if (error) {
    throw error;
  }
}

export async function confirmEmailCode(
  { newEmail, otp, address }: ConfirmEmailCodeInput,
  currentEmail: string
) {
  const supabase = await createAuthClient();
  // The current address comes from the session, never from the client.
  const { error } = await supabase.auth.verifyOtp({
    email: address === "current" ? currentEmail : newEmail,
    token: otp,
    type: "email_change",
  });
  if (error) {
    throw error;
  }
}

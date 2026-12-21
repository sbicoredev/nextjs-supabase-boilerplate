import "server-only";

import type { JwtPayload } from "@supabase/supabase-js";

import { reportError } from "~/lib/error-reporter";
import { toAuthUser } from "~/server/auth/to-auth-user";
import { withRls } from "~/server/db/client";
import { profilesRepo } from "~/server/db/repositories/profiles";
import { rpc } from "~/server/db/rpc";
import { removeAllAvatars } from "~/server/storage/avatars";
import { createAdminClient } from "~/server/supabase/admin-client";

import type { BanUserInput, SetRoleInput, UserIdInput } from "../schemas";
import { PAGE_SIZE } from "../schemas";

/**
 * Every change is authorized by the DATABASE first: the `private.admin_*`
 * functions raise unless the caller is an admin acting on someone else. Only
 * after that does anything use the secret key, which bypasses RLS.
 */

/** A ban Supabase Auth treats as permanent (about 100 years). */
const PERMANENT_BAN = "876000h";

const authorize = (claims: JwtPayload, userId: string) =>
  withRls(claims, (tx) => rpc.assertAdminTarget(tx, userId));

export function listUsers(
  { q, page }: { q: string; page: number },
  claims: JwtPayload
) {
  return withRls(claims, async (tx) => {
    const { rows, total } = await profilesRepo.search(tx, {
      q,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    });
    return {
      users: rows.map((row) => ({
        ...toAuthUser(row),
        emailVerified: row.emailVerified,
        createdAt: row.createdAt,
      })),
      total,
    };
  });
}

export async function setUserRole(input: SetRoleInput, claims: JwtPayload) {
  await withRls(claims, (tx) => rpc.adminSetRole(tx, input.userId, input.role));
}

export async function banUser(input: BanUserInput, claims: JwtPayload) {
  // Authorize first, then ban, then record why: a failed ban never leaves a
  // reason behind for a user who is not banned.
  await authorize(claims, input.userId);
  const { error } = await createAdminClient().auth.admin.updateUserById(
    input.userId,
    { ban_duration: input.days ? `${input.days * 24}h` : PERMANENT_BAN }
  );
  if (error) {
    throw error;
  }
  await withRls(claims, (tx) =>
    rpc.adminSetBanReason(tx, input.userId, input.reason ?? null)
  );
  await revokeUserSessions(input, claims);
}

export async function unbanUser({ userId }: UserIdInput, claims: JwtPayload) {
  await authorize(claims, userId);
  const { error } = await createAdminClient().auth.admin.updateUserById(
    userId,
    { ban_duration: "none" }
  );
  if (error) {
    throw error;
  }
  await withRls(claims, (tx) => rpc.adminSetBanReason(tx, userId, null));
}

export async function removeUser({ userId }: UserIdInput, claims: JwtPayload) {
  await authorize(claims, userId);
  // Profile, notifications and preferences go with it (on delete cascade).
  const { error } = await createAdminClient().auth.admin.deleteUser(userId);
  if (error) {
    throw error;
  }
  // After the account: a failure here only leaves inert files behind.
  try {
    await removeAllAvatars(userId);
  } catch (cleanupError) {
    reportError(cleanupError, { scope: "avatar-cleanup-after-delete" });
  }
}

export async function revokeUserSessions(
  { userId }: UserIdInput,
  claims: JwtPayload
) {
  await withRls(claims, (tx) => rpc.adminRevokeSessions(tx, userId));
}

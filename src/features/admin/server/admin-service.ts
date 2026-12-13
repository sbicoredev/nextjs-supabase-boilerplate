import "server-only";

import type { JwtPayload } from "@supabase/supabase-js";
import { count, desc, ilike, sql } from "drizzle-orm";

import { profiles } from "~/features/auth/server/db-schema";
import { toAuthUser } from "~/features/auth/server/to-auth-user";
import { withRls } from "~/server/db/client";
import { removeAllAvatars } from "~/server/storage/avatars";
import { createAdminClient } from "~/server/supabase/clients";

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
  withRls(claims, (tx) =>
    tx.execute(sql`select private.assert_admin_target(${userId}::uuid)`)
  );

export function listUsers(
  { q, page }: { q: string; page: number },
  claims: JwtPayload
) {
  // Escape LIKE wildcards so the search term is taken literally.
  const filter = q
    ? ilike(profiles.email, `%${q.replaceAll(/[\\%_]/gu, "\\$&")}%`)
    : undefined;
  return withRls(claims, async (tx) => {
    const rows = await tx
      .select()
      .from(profiles)
      .where(filter)
      .orderBy(desc(profiles.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE);
    const [total] = await tx
      .select({ value: count() })
      .from(profiles)
      .where(filter);
    return {
      users: rows.map((row) => ({
        ...toAuthUser(row),
        emailVerified: row.emailVerified,
        createdAt: row.createdAt,
      })),
      total: total?.value ?? 0,
    };
  });
}

export async function setUserRole(input: SetRoleInput, claims: JwtPayload) {
  await withRls(claims, (tx) =>
    tx.execute(
      sql`select private.admin_set_role(${input.userId}::uuid, ${input.role})`
    )
  );
}

export async function banUser(input: BanUserInput, claims: JwtPayload) {
  await withRls(claims, (tx) =>
    tx.execute(
      sql`select private.admin_set_ban_reason(${input.userId}::uuid, ${input.reason ?? null})`
    )
  );
  const { error } = await createAdminClient().auth.admin.updateUserById(
    input.userId,
    { ban_duration: input.days ? `${input.days * 24}h` : PERMANENT_BAN }
  );
  if (error) {
    throw error;
  }
  await revokeUserSessions(input, claims);
}

export async function unbanUser({ userId }: UserIdInput, claims: JwtPayload) {
  await withRls(claims, (tx) =>
    tx.execute(sql`select private.admin_set_ban_reason(${userId}::uuid, null)`)
  );
  const { error } = await createAdminClient().auth.admin.updateUserById(
    userId,
    { ban_duration: "none" }
  );
  if (error) {
    throw error;
  }
}

export async function removeUser({ userId }: UserIdInput, claims: JwtPayload) {
  await authorize(claims, userId);
  await removeAllAvatars(userId);
  // Profile, notifications and preferences go with it (on delete cascade).
  const { error } = await createAdminClient().auth.admin.deleteUser(userId);
  if (error) {
    throw error;
  }
}

export async function revokeUserSessions(
  { userId }: UserIdInput,
  claims: JwtPayload
) {
  await withRls(claims, (tx) =>
    tx.execute(sql`select private.admin_revoke_sessions(${userId}::uuid)`)
  );
}

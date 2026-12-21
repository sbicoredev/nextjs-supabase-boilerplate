import "server-only";

import { sql } from "drizzle-orm";

import type { DeviceSession } from "~/domain/session";

import type { Executor } from "./client";

/**
 * Typed wrappers for the SECURITY DEFINER functions in the `private` schema
 * (supabase/migrations/*_security.sql, *_session_expiry.sql). This is the only
 * place that writes `select private.…` SQL, so a rename or a changed signature
 * is one edit here instead of a search across services.
 *
 * Which role may call what is decided by the GRANTs in the migrations, not
 * here: the "user" functions run inside `withRls`, `createNotification` runs
 * through `asServer`.
 */

export const rpc = {
  /** Deletes the caller's own session row once it is past the lifetime limit. */
  expireCurrentSession: (tx: Executor) =>
    tx.execute(sql`select private.expire_current_session()`),

  recordSessionDevice: (tx: Executor, userAgent: string | null, ip: string) =>
    tx.execute(sql`select private.record_session_device(${userAgent}, ${ip})`),

  listMySessions: async (tx: Executor): Promise<DeviceSession[]> => {
    const { rows } = await tx.execute<{
      id: string;
      user_agent: string | null;
      ip: string | null;
      created_at: Date | string;
    }>(sql`select * from private.list_my_sessions()`);
    return rows.map((row) => ({
      id: row.id,
      userAgent: row.user_agent,
      ip: row.ip,
      createdAt: new Date(row.created_at).toISOString(),
    }));
  },

  revokeMySession: (tx: Executor, sessionId: string) =>
    tx.execute(sql`select private.revoke_my_session(${sessionId}::uuid)`),

  /** Raises unless the caller is an admin acting on someone else. */
  assertAdminTarget: (tx: Executor, userId: string) =>
    tx.execute(sql`select private.assert_admin_target(${userId}::uuid)`),

  adminSetRole: (tx: Executor, userId: string, role: string) =>
    tx.execute(sql`select private.admin_set_role(${userId}::uuid, ${role})`),

  adminSetBanReason: (tx: Executor, userId: string, reason: string | null) =>
    tx.execute(
      sql`select private.admin_set_ban_reason(${userId}::uuid, ${reason})`
    ),

  adminRevokeSessions: (tx: Executor, userId: string) =>
    tx.execute(sql`select private.admin_revoke_sessions(${userId}::uuid)`),

  /** Server-only: there is deliberately no way for a signed-in user to call it. */
  createNotification: (
    db: Executor,
    userId: string,
    input: { title: string; body: string; actionsJson: string | null }
  ) =>
    db.execute(
      sql`select private.create_notification(${userId}::uuid, ${input.title}, ${input.body}, ${input.actionsJson}::jsonb)`
    ),
};

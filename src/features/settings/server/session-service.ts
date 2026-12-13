import "server-only";

import type { JwtPayload } from "@supabase/supabase-js";
import { sql } from "drizzle-orm";

import { withRls } from "~/server/db/client";
import { createAuthClient } from "~/server/supabase/clients";

import type { SessionIdInput } from "../schemas/session-schema";

export async function listSessions(claims: JwtPayload) {
  const { rows } = await withRls(claims, (tx) =>
    tx.execute<{
      id: string;
      user_agent: string | null;
      ip: string | null;
      created_at: Date | string;
    }>(sql`select * from private.list_my_sessions()`)
  );
  return rows.map((row) => ({
    id: row.id,
    userAgent: row.user_agent,
    ip: row.ip,
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

/** The function only deletes sessions that belong to the caller. */
export async function revokeSession(
  { sessionId }: SessionIdInput,
  claims: JwtPayload
) {
  await withRls(claims, (tx) =>
    tx.execute(sql`select private.revoke_my_session(${sessionId}::uuid)`)
  );
}

export async function revokeOtherSessions() {
  const supabase = await createAuthClient();
  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (error) {
    throw error;
  }
}

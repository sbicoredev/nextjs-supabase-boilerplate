import "server-only";

import type { JwtPayload } from "@supabase/supabase-js";

import { withRls } from "~/server/db/client";
import { rpc } from "~/server/db/rpc";
import { createAuthClient } from "~/server/supabase/clients";

import type { SessionIdInput } from "../schemas/session-schema";

export const listSessions = (claims: JwtPayload) =>
  withRls(claims, (tx) => rpc.listMySessions(tx));

/** The function only deletes sessions that belong to the caller. */
export async function revokeSession(
  { sessionId }: SessionIdInput,
  claims: JwtPayload
) {
  await withRls(claims, (tx) => rpc.revokeMySession(tx, sessionId));
}

export async function revokeOtherSessions() {
  const supabase = await createAuthClient();
  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (error) {
    throw error;
  }
}

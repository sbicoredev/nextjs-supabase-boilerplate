import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { sql } from "drizzle-orm";
import { headers } from "next/headers";

import { reportError } from "~/lib/error-reporter";
import { withRls } from "~/server/db/client";
import { resolveIp } from "~/server/get-ip";

/** Call after any step that creates a session. Never fails the sign-in. */
export async function recordSessionDevice(
  supabase: SupabaseClient,
  accessToken: string
) {
  try {
    const { data } = await supabase.auth.getClaims(accessToken);
    if (!data) {
      return;
    }
    const requestHeaders = await headers();
    await withRls(data.claims, (tx) =>
      tx.execute(
        sql`select private.record_session_device(${requestHeaders.get("user-agent")}, ${resolveIp(requestHeaders)})`
      )
    );
  } catch (error) {
    reportError(error, { scope: "session-device" });
  }
}

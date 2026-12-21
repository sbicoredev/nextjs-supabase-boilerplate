import "server-only";

import { headers } from "next/headers";

import { reportError } from "~/lib/error-reporter";
import { withRls } from "~/server/db/client";
import { rpc } from "~/server/db/rpc";
import { resolveIp } from "~/server/get-ip";
import type { AuthOnlyClient } from "~/server/supabase/clients";

/** Call after any step that creates a session. Never fails the sign-in. */
export async function recordSessionDevice(
  supabase: AuthOnlyClient,
  accessToken: string
) {
  try {
    const { data } = await supabase.auth.getClaims(accessToken);
    if (!data) {
      return;
    }
    const requestHeaders = await headers();
    await withRls(data.claims, (tx) =>
      rpc.recordSessionDevice(
        tx,
        requestHeaders.get("user-agent"),
        resolveIp(requestHeaders)
      )
    );
  } catch (error) {
    reportError(error, { scope: "session-device" });
  }
}

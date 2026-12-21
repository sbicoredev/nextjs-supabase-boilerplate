import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { reportError } from "~/lib/error-reporter";
import { asServer } from "~/server/db/client";

// This route is public and unlimited, so a flood of requests must not become a
// flood of queries: share one probe per instance for a few seconds.
const PROBE_TTL_MS = 5000;
let probe: { at: number; result: Promise<unknown> } | undefined;

function probeDatabase() {
  const now = Date.now();
  if (!probe || now - probe.at > PROBE_TTL_MS) {
    const result = asServer((db) => db.execute(sql`select 1`));
    // A failure must not stick for the whole TTL.
    const entry = { at: now, result };
    result.catch(() => {
      // Only clear our own entry, not a newer probe started since.
      if (probe === entry) {
        probe = undefined;
      }
    });
    probe = entry;
  }
  return probe.result;
}

/**
 * Liveness/readiness probe for the Docker HEALTHCHECK (see Dockerfile) and
 * any external uptime monitor.
 *
 * Deliberately checks only the database — the one dependency every request
 * needs regardless of route. Rate-limit backend (Upstash/Redis) is NOT
 * checked here: it fails closed on its own (see
 * src/server/rate-limit/check.ts) and an outage there shouldn't take the
 * whole container out of rotation.
 *
 * No auth, no rate limiting on this route by design — it needs to stay
 * reachable during startup and from container-internal healthchecks that
 * don't send cookies.
 */
export async function GET() {
  try {
    await probeDatabase();
    return NextResponse.json(
      { status: "ok", timestamp: new Date().toISOString() },
      { status: 200 }
    );
  } catch (error) {
    // Deliberately no error detail in the response body — this endpoint is
    // reachable pre-auth, so it shouldn't leak connection strings or stack
    // traces. The detail goes to the structured logs instead.
    reportError(error, { scope: "health-check" });
    return NextResponse.json(
      { status: "error", timestamp: new Date().toISOString() },
      { status: 503 }
    );
  }
}

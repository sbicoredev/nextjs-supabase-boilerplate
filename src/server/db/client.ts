import "server-only";

import type { JwtPayload } from "@supabase/supabase-js";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { serverEnv } from "~/env/server";
import { reportError } from "~/lib/error-reporter";

import * as schema from "./schema";
import { resolveDbConfig } from "./ssl";

const CONNECTION_TIMEOUT_MS = 5000;
const IDLE_TIMEOUT_MS = 30_000;
const STATEMENT_TIMEOUT_MS = 15_000;

function createDb() {
  const pool = new Pool({
    ...resolveDbConfig(serverEnv.DATABASE_URL, {
      mode: serverEnv.DATABASE_SSL,
      ca: serverEnv.DATABASE_CA_CERT,
    }),
    // Without these, a busy pool queues requests forever and a stuck query
    // holds its connection indefinitely.
    max: serverEnv.DATABASE_POOL_MAX,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: IDLE_TIMEOUT_MS,
    statement_timeout: STATEMENT_TIMEOUT_MS,
  });
  // Without a listener, an error on an idle connection (a pooler restart, a
  // dropped network) is an uncaught exception and takes the process down.
  pool.on("error", (error) => reportError(error, { scope: "db-pool" }));
  return drizzle({ client: pool, schema });
}

type Db = ReturnType<typeof createDb>;

/** Cached on globalThis so development HMR does not open a new pool per edit. */
const globalForDb = globalThis as unknown as { appDb: Db | undefined };

/**
 * Created on first use, not at import. `next build` (and the Docker build)
 * runs with SKIP_ENV_VALIDATION=1 and no DATABASE_URL, and page-data
 * collection imports every route module: a pool built at import time would
 * throw there.
 *
 * Deliberately NOT exported: every query has to go through one of the helpers
 * below, so there is no way to run one without choosing an identity.
 */
function getDb(): Db {
  globalForDb.appDb ??= createDb();
  return globalForDb.appDb;
}

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
/** What `rpc` needs: both a transaction and the plain client can `execute`. */
export type Executor = Pick<Tx, "execute">;

/**
 * Run queries as the signed-in user, with Row Level Security applied.
 *
 * `claims` MUST come from `supabase.auth.getClaims()` (signature verified),
 * never from anything the client sent. Both settings are transaction-local, so
 * this is safe behind Supabase's transaction-mode pooler.
 */
export function withRls<T>(
  claims: JwtPayload,
  run: (tx: Tx) => Promise<T>
): Promise<T> {
  return getDb().transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('request.jwt.claims', ${JSON.stringify(claims)}, true), set_config('role', 'authenticated', true)`
    );
    return run(tx);
  });
}

/**
 * Trusted server work with no user behind it. Runs as `app_server`, which can
 * only call the few functions explicitly granted to it.
 */
export function asServer<T>(run: (database: Db) => Promise<T>) {
  return run(getDb());
}

import { pgSchema } from "drizzle-orm/pg-core";

/**
 * Every application table lives in the `app` schema, which is NOT listed in the
 * Supabase Data API's exposed schemas (supabase/config.jsonc), so none of them
 * is reachable over REST/GraphQL. Access goes through the server (see
 * server/db/client.ts) and is still subject to RLS.
 *
 * RLS policies, grants, triggers and functions are SQL:
 * supabase/migrations/*_security.sql.
 */
export const app = pgSchema("app");

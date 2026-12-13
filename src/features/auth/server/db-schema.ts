import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  pgSchema,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";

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

/** One row per `auth.users` row, created by a database trigger. */
export const profiles = app.table(
  "profiles",
  {
    id: uuid("id")
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    name: text("name").notNull().default(""),
    /** Object path in the private `avatars` bucket: `<user id>/<file>`. */
    avatarPath: text("avatar_path"),
    /** Picture supplied by an OAuth provider (https only). */
    avatarUrl: text("avatar_url"),
    role: text("role", { enum: ["admin", "user"] })
      .notNull()
      .default("user"),
    /** Mirrors auth.users.banned_until. */
    bannedUntil: timestamp("banned_until", { withTimezone: true }),
    banReason: text("ban_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    check("profiles_role_check", sql`${table.role} in ('admin', 'user')`),
    check("profiles_name_length", sql`char_length(${table.name}) <= 100`),
    check(
      "profiles_avatar_path_owned",
      sql`${table.avatarPath} is null or starts_with(${table.avatarPath}, ${table.id}::text || '/')`
    ),
  ]
);

/**
 * Browser and IP captured at sign-in, for the sessions screen. Supabase Auth
 * only sees this server's address and user agent, so the app records them.
 */
export const sessionDevices = app.table("session_devices", {
  sessionId: uuid("session_id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  userAgent: text("user_agent"),
  ip: text("ip"),
});

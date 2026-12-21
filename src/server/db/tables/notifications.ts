import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  jsonb,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import type {
  NotificationAction,
  NotificationChannel,
  NotificationStatus,
} from "~/domain/notification";

import { app } from "./app";
import { profiles } from "./profiles";

export const notification = app.table(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    status: text("status")
      .$type<NotificationStatus>()
      .default("unread")
      .notNull(),
    actions: jsonb("actions").$type<NotificationAction[]>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  // Every query is "this user's notifications, newest first".
  (table) => [
    index("notification_user_id_created_at_idx").on(
      table.userId,
      table.createdAt
    ),
    check(
      "notification_status_check",
      sql`${table.status} in ('unread', 'read')`
    ),
  ]
);

export const notificationPreference = app.table("notification_preferences", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  type: text("type").$type<NotificationChannel>().default("all").notNull(),
  mobile: boolean("mobile").default(false).notNull(),
  communicationEmails: boolean("communication_emails").default(false).notNull(),
  socialEmails: boolean("social_emails").default(true).notNull(),
  marketingEmails: boolean("marketing_emails").default(false).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

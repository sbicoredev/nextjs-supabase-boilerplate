import "server-only";

import type { JwtPayload } from "@supabase/supabase-js";

import type {
  NotificationAction,
  NotificationItem,
  NotificationPreferences,
  NotificationSummary,
} from "~/domain/notification";
import { ActionError } from "~/server/actions/action-error";
import { asServer, withRls } from "~/server/db/client";
import { rpc } from "~/server/db/rpc";
import { isSafeRedirectPath } from "~/utils/safe-redirect";

import type { UpdatePreferencesInput } from "../schemas";
import * as repository from "./repository";

const LIST_LIMIT = 50;

function toItem(row: repository.NotificationRow): NotificationItem {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    actions: row.actions ?? [],
  };
}

/** Latest notifications plus the total unread count (not just the page). */
export function getNotificationSummary(
  claims: JwtPayload
): Promise<NotificationSummary> {
  return withRls(claims, async (tx) => {
    const rows = await repository.listByUser(tx, claims.sub, LIST_LIMIT);
    const unreadCount = await repository.countUnread(tx, claims.sub);
    return { items: rows.map(toItem), unreadCount };
  });
}

/**
 * Create a notification for any user from trusted server code, e.g.
 *   await createNotification(user.id, { title: "...", body: "..." });
 * There is deliberately no client-facing action for this.
 */
export async function createNotification(
  userId: string,
  input: { title: string; body: string; actions?: NotificationAction[] }
) {
  for (const action of input.actions ?? []) {
    if (!isSafeRedirectPath(action.href)) {
      throw new Error(
        `Notification action "${action.id}" must link to a path on this site.`
      );
    }
  }
  const actions = input.actions ? JSON.stringify(input.actions) : null;
  await asServer((db) =>
    rpc.createNotification(db, userId, {
      title: input.title,
      body: input.body,
      actionsJson: actions,
    })
  );
}

export async function markNotificationRead(claims: JwtPayload, id: string) {
  const rows = await withRls(claims, (tx) =>
    repository.markRead(tx, claims.sub, id)
  );
  if (rows.length === 0) {
    throw new ActionError("Notification not found.");
  }
}

export async function markAllNotificationsRead(claims: JwtPayload) {
  await withRls(claims, (tx) => repository.markAllRead(tx, claims.sub));
}

export async function deleteNotification(claims: JwtPayload, id: string) {
  const rows = await withRls(claims, (tx) =>
    repository.remove(tx, claims.sub, id)
  );
  if (rows.length === 0) {
    throw new ActionError("Notification not found.");
  }
}

const DEFAULT_PREFERENCES: NotificationPreferences = {
  type: "all",
  mobile: false,
  communicationEmails: false,
  socialEmails: true,
  marketingEmails: false,
  securityEmails: true,
};

export async function getPreferences(
  claims: JwtPayload
): Promise<NotificationPreferences> {
  const row = await withRls(claims, (tx) =>
    repository.findPreferences(tx, claims.sub)
  );
  return toPreferences(row);
}

function toPreferences(
  row: repository.PreferenceRow | undefined
): NotificationPreferences {
  if (!row) {
    return DEFAULT_PREFERENCES;
  }
  return {
    type: row.type as NotificationPreferences["type"],
    mobile: row.mobile,
    communicationEmails: row.communicationEmails,
    socialEmails: row.socialEmails,
    marketingEmails: row.marketingEmails,
    securityEmails: true,
  };
}

export async function updatePreferences(
  claims: JwtPayload,
  input: UpdatePreferencesInput
) {
  // The upsert already returns the saved row: no second query needed.
  const row = await withRls(claims, (tx) =>
    repository.upsertPreferences(tx, claims.sub, input)
  );
  return toPreferences(row);
}

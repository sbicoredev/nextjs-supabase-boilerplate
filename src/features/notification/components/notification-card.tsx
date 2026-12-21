"use client";

import { cn } from "cn";
import { CheckIcon, ExternalLinkIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "~/components/ui/button";
import type {
  NotificationAction,
  NotificationStatus,
} from "~/domain/notification";
import { isSafeRedirectPath } from "~/utils/safe-redirect";

import {
  useDeleteNotification,
  useMarkNotificationRead,
} from "../hooks/use-notifications";

type Props = {
  id: string;
  title: string;
  body: string;
  status: NotificationStatus;
  createdAt?: string | Date;
  actions?: NotificationAction[];
  className?: string;
};

const ACTION_VARIANT = {
  primary: "default",
  danger: "destructive",
  default: "outline",
} as const;

export const NotificationCard = ({
  id,
  title,
  body,
  status = "unread",
  createdAt,
  actions = [],
  className,
}: Props) => {
  const router = useRouter();
  const { mutate: markAsRead } = useMarkNotificationRead();
  const { mutate: remove, isPending: isRemoving } = useDeleteNotification();
  const isUnread = status === "unread";
  // `createNotification` rejects other links, but rows can also be written from
  // SQL. A link that would leave the site gets no button.
  const links = actions.filter((action) => isSafeRedirectPath(action.href));

  const onAction = (action: NotificationAction) => {
    if (isUnread) {
      markAsRead(id);
    }
    router.push(action.href);
  };
  const handleMarkAsRead = () => markAsRead(id);
  const handleRemove = () => remove(id);

  return (
    <div
      className={cn(
        "group relative w-full rounded-md transition-all",
        isUnread ? "bg-muted" : "bg-muted/40",
        className
      )}
    >
      <div className="px-4 py-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <h3
                className={cn(
                  "text-sm leading-tight font-semibold",
                  isUnread ? "text-foreground" : "text-muted-foreground"
                )}
              >
                {title}
              </h3>
              {isUnread ? (
                <div className="size-2 shrink-0 rounded-full bg-sky-500" />
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">{body}</p>
          </div>

          <div className="flex shrink-0 items-center">
            {isUnread ? (
              <button
                aria-label="Mark as read"
                className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                onClick={handleMarkAsRead}
                type="button"
              >
                <CheckIcon size={16} />
              </button>
            ) : null}
            <button
              aria-label="Dismiss notification"
              className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
              disabled={isRemoving}
              onClick={handleRemove}
              type="button"
            >
              <XIcon size={16} />
            </button>
          </div>
        </div>

        <div className="mt-3 flex items-end justify-between">
          {links.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              {links.map((action) => (
                <Button
                  key={action.id}
                  onClick={() => onAction(action)}
                  size="xs"
                  type="button"
                  variant={ACTION_VARIANT[action.style ?? "default"]}
                >
                  <span>{action.label}</span>
                  <ExternalLinkIcon size={12} strokeWidth={2.5} />
                </Button>
              ))}
            </div>
          ) : null}
          {createdAt ? (
            <span
              className="inline-block text-[11px] text-muted-foreground/60"
              suppressHydrationWarning
            >
              {formatDate(createdAt)}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
};

function formatDate(date: string | Date): string {
  const d = new Date(date);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMins < 1) {
    return "Just now";
  }
  if (diffMins < 60) {
    return `${diffMins}m ago`;
  }
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }
  if (diffDays < 7) {
    return `${diffDays}d ago`;
  }

  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

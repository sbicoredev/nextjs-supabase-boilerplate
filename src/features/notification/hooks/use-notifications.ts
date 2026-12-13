"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  deleteNotificationAction,
  listNotificationsAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "../actions/notification-action";
import type { NotificationSummary } from "../types";

export const notificationsKey = ["notifications"] as const;

const EMPTY: NotificationSummary = { items: [], unreadCount: 0 };

/**
 * Pass `initialData` (fetched in a Server Component) from the one place that
 * mounts first; every other consumer then reads the same cached query.
 */
export const useNotifications = (initialData?: NotificationSummary) =>
  useQuery({
    queryKey: notificationsKey,
    queryFn: async () => {
      const result = await listNotificationsAction();
      if (result?.serverError) {
        throw new Error(result.serverError);
      }
      return result?.data ?? EMPTY;
    },
    initialData,
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
    // The list is a background widget: a failed poll shouldn't toast.
    meta: { skipGlobalHandler: true },
  });

/** Optimistically rewrites the cached summary, rolling back on error. */
function useOptimisticMutation<TVars>(
  mutationFn: (vars: TVars) => Promise<unknown>,
  update: (current: NotificationSummary, vars: TVars) => NotificationSummary
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: TVars) => {
      const result = (await mutationFn(vars)) as
        | { serverError?: string }
        | undefined;
      if (result?.serverError) {
        throw new Error(result.serverError);
      }
      return result;
    },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: notificationsKey });
      const previous =
        queryClient.getQueryData<NotificationSummary>(notificationsKey);
      if (previous) {
        queryClient.setQueryData(notificationsKey, update(previous, vars));
      }
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(notificationsKey, context.previous);
      }
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: notificationsKey }),
  });
}

export const useMarkNotificationRead = () =>
  useOptimisticMutation(
    (id: string) => markNotificationReadAction({ id }),
    (current, id) => {
      const target = current.items.find((n) => n.id === id);
      return {
        items: current.items.map((n) =>
          n.id === id ? { ...n, status: "read" as const } : n
        ),
        unreadCount:
          target?.status === "unread"
            ? Math.max(current.unreadCount - 1, 0)
            : current.unreadCount,
      };
    }
  );

export const useMarkAllNotificationsRead = () =>
  useOptimisticMutation(
    () => markAllNotificationsReadAction(),
    (current) => ({
      items: current.items.map((n) => ({ ...n, status: "read" as const })),
      unreadCount: 0,
    })
  );

export const useDeleteNotification = () =>
  useOptimisticMutation(
    (id: string) => deleteNotificationAction({ id }),
    (current, id) => {
      const target = current.items.find((n) => n.id === id);
      return {
        items: current.items.filter((n) => n.id !== id),
        unreadCount:
          target?.status === "unread"
            ? Math.max(current.unreadCount - 1, 0)
            : current.unreadCount,
      };
    }
  );

// Client-safe exports only. Server code imports from
// "~/features/notification/server/notification-service" directly so it never
// ends up in a client bundle through this barrel.
// biome-ignore lint/performance/noBarrelFile: the feature's public API; deep imports are the exception, see README "Adding a new feature".
export { NotificationCard } from "./components/notification-card";
export { NotificationTrigger } from "./components/notification-trigger";
export { Notifications } from "./components/notifications";
export type {
  NotificationAction,
  NotificationItem,
  NotificationStatus,
  NotificationSummary,
} from "./types";

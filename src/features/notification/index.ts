// Client-safe exports only. Server code imports from
// "~/features/notification/server/notification-service" directly so it never
// ends up in a client bundle through this barrel.

export type {
  NotificationAction,
  NotificationItem,
  NotificationStatus,
  NotificationSummary,
} from "~/domain/notification";

export { NotificationCard } from "./components/notification-card";
export { NotificationSettings } from "./components/notification-settings";
export { NotificationTrigger } from "./components/notification-trigger";
export { Notifications } from "./components/notifications";

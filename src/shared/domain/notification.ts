export const NOTIFICATION_STATUSES = ["unread", "read"] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

export type ActionStyle = "primary" | "danger" | "default";

/** A button on a notification that navigates somewhere inside the app. */
export type NotificationAction = {
  id: string;
  label: string;
  /** Path on this site, e.g. "/dashboard/settings/security". Not a full URL. */
  href: string;
  style?: ActionStyle;
};

/** Serializable shape sent to the client (dates are ISO strings). */
export type NotificationItem = {
  id: string;
  title: string;
  body: string;
  status: NotificationStatus;
  createdAt: string;
  actions: NotificationAction[];
};

export type NotificationSummary = {
  items: NotificationItem[];
  unreadCount: number;
};

export const NOTIFICATION_CHANNELS = ["all", "mentions", "none"] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export type NotificationPreferences = {
  type: NotificationChannel;
  mobile: boolean;
  communicationEmails: boolean;
  socialEmails: boolean;
  marketingEmails: boolean;
  /** Security emails (OTP codes, sign-in alerts) are always on. */
  securityEmails: true;
};

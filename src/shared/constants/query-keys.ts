/** TanStack Query keys shared across features, so none of them hard-codes a string. */
export const QUERY_KEYS = {
  /** The signed-in user, as fetched from /api/session. */
  session: ["session"],
  /** The user's active sessions (devices), from /api/sessions. */
  sessions: ["sessions"],
  /** Notification summary, from /api/notifications. */
  notifications: ["notifications"],
} as const;

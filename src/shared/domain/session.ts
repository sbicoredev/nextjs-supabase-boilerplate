/** One signed-in device/browser of the user (a row of `auth.sessions` plus what we know of it). */
export type DeviceSession = {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
};

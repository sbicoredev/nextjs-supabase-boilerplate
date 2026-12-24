// @vitest-environment node
import { readdirSync } from "node:fs";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { ErrorMessage } from "~/constants/error-message";

import * as admin from "./admin/actions/admin-action";
import * as auth from "./auth/actions/auth-action";
import * as notification from "./notification/actions/notification-action";
import * as profile from "./settings/actions/profile-action";
import * as session from "./settings/actions/session-action";

const mocks = vi.hoisted(() => {
  const service = (names: string[]) =>
    Object.fromEntries(names.map((name) => [name, vi.fn(async () => ({}))]));
  return {
    getCurrentSession: vi.fn(),
    services: {
      admin: service([
        "banUser",
        "removeUser",
        "revokeUserSessions",
        "setUserRole",
        "unbanUser",
      ]),
      notification: service([
        "deleteNotification",
        "markAllNotificationsRead",
        "markNotificationRead",
        "updatePreferences",
      ]),
      avatar: service(["setAvatar"]),
      profile: service([
        "changePassword",
        "confirmEmailCode",
        "deleteAccount",
        "requestEmailChange",
        "updateProfile",
      ]),
      session: service(["revokeOtherSessions", "revokeSession"]),
      auth: service([
        "getOAuthUrl",
        "requestPasswordResetOtp",
        "resetPassword",
        "sendVerificationOtp",
        "signInWithPassword",
        "signOut",
        "signUpWithPassword",
        "verifyEmailOtp",
      ]),
    },
  };
});

vi.mock("~/env/server", () => ({
  serverEnv: { RATE_LIMIT_ENABLED: false, NODE_ENV: "test" },
}));
vi.mock("~/server/auth/get-current-session", () => ({
  getCurrentSession: mocks.getCurrentSession,
}));
vi.mock("~/server/get-ip", () => ({ getIP: async () => "203.0.113.1" }));
vi.mock("~/server/storage/avatars", () => mocks.services.avatar);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("./admin/server/admin-service", () => mocks.services.admin);
vi.mock(
  "./notification/server/notification-service",
  () => mocks.services.notification
);
vi.mock("./settings/server/profile-service", () => mocks.services.profile);
vi.mock("./settings/server/session-service", () => mocks.services.session);
vi.mock("./auth/server/auth-service", () => mocks.services.auth);

type Result = { serverError?: string; validationErrors?: unknown };
type Action = (input?: unknown) => Promise<Result>;

const password = "Abcdefgh123";
const SELF = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";
const ITEM = "00000000-0000-4000-8000-000000000003";
const newEmail = "new@example.com";

/** Every action that needs a session, with input that passes its schema. */
const SIGNED_IN: Record<string, [unknown, unknown]> = {
  markNotificationReadAction: [
    notification.markNotificationReadAction,
    { id: ITEM },
  ],
  markAllNotificationsReadAction: [
    notification.markAllNotificationsReadAction,
    undefined,
  ],
  deleteNotificationAction: [
    notification.deleteNotificationAction,
    { id: ITEM },
  ],
  updatePreferencesAction: [
    notification.updatePreferencesAction,
    {
      type: "all",
      mobile: false,
      communicationEmails: true,
      socialEmails: true,
      marketingEmails: false,
    },
  ],
  updateProfileAction: [profile.updateProfileAction, { name: "Ann" }],
  uploadAvatarAction: [profile.uploadAvatarAction, new FormData()],
  removeAvatarAction: [profile.removeAvatarAction, undefined],
  changePasswordAction: [
    profile.changePasswordAction,
    {
      currentPassword: password,
      newPassword: `${password}4`,
      confirmPassword: `${password}4`,
    },
  ],
  deleteAccountAction: [profile.deleteAccountAction, { password }],
  requestEmailChangeAction: [profile.requestEmailChangeAction, { newEmail }],
  confirmEmailCodeAction: [
    profile.confirmEmailCodeAction,
    { newEmail, address: "current", otp: "123456" },
  ],
  revokeSessionAction: [session.revokeSessionAction, { sessionId: ITEM }],
  revokeOtherSessionsAction: [session.revokeOtherSessionsAction, undefined],
};

const ADMIN_ONLY: Record<string, [unknown, unknown]> = {
  setUserRoleAction: [
    admin.setUserRoleAction,
    { userId: OTHER, role: "admin" },
  ],
  banUserAction: [admin.banUserAction, { userId: OTHER }],
  unbanUserAction: [admin.unbanUserAction, { userId: OTHER }],
  removeUserAction: [admin.removeUserAction, { userId: OTHER }],
  revokeUserSessionsAction: [admin.revokeUserSessionsAction, { userId: OTHER }],
};

/** The flows a signed-out visitor has to be able to run. */
const PUBLIC = Object.keys(auth);

const signedInAs = (role: "admin" | "user") =>
  mocks.getCurrentSession.mockResolvedValue({
    user: { id: SELF, email: "me@example.com", role },
    session: { id: "current" },
    claims: { sub: SELF },
  });

const serviceCalls = () =>
  Object.values(mocks.services)
    .flatMap((service) => Object.values(service))
    .reduce((total, fn) => total + fn.mock.calls.length, 0);

const run = ([action, input]: [unknown, unknown]) => (action as Action)(input);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentSession.mockResolvedValue(null);
});

describe("Server Action authorization", () => {
  it("classifies every action (add new ones to a list above)", () => {
    const files = readdirSync("src/features", { recursive: true })
      .map(String)
      .filter((file) => /[/\\]actions[/\\][^/\\]+\.ts$/u.test(file))
      .filter((file) => !file.endsWith(".test.ts"));
    expect(files).toHaveLength(5);

    const exported = [admin, auth, notification, profile, session].flatMap(
      (module) => Object.keys(module)
    );
    expect(exported.toSorted()).toEqual(
      [
        ...PUBLIC,
        ...Object.keys(SIGNED_IN),
        ...Object.keys(ADMIN_ONLY),
      ].toSorted()
    );
    expect(PUBLIC).toHaveLength(8);
  });

  it.each(Object.entries({ ...SIGNED_IN, ...ADMIN_ONLY }))(
    "%s rejects anonymous callers",
    async (_name, entry) => {
      const result = await run(entry);
      expect(result.serverError).toBe(ErrorMessage.auth.unauthorized);
      expect(serviceCalls()).toBe(0);
    }
  );

  it.each(Object.entries(ADMIN_ONLY))(
    "%s rejects non-admins",
    async (_name, entry) => {
      signedInAs("user");
      const result = await run(entry);
      expect(result.serverError).toBe(ErrorMessage.auth.forbidden);
      expect(serviceCalls()).toBe(0);
    }
  );

  // Positive controls: without them the rejections above could pass because
  // the input or the mocks were wrong.
  it.each(Object.entries(SIGNED_IN))(
    "%s runs for a signed-in user",
    async (_name, entry) => {
      signedInAs("user");
      const result = await run(entry);
      expect(result.serverError).toBeUndefined();
      expect(result.validationErrors).toBeUndefined();
      expect(serviceCalls()).toBe(1);
    }
  );

  it.each(Object.entries(ADMIN_ONLY))(
    "%s runs for an admin",
    async (_name, entry) => {
      signedInAs("admin");
      const result = await run(entry);
      expect(result.serverError).toBeUndefined();
      expect(serviceCalls()).toBe(1);
    }
  );

  it.each(["setUserRoleAction", "banUserAction", "removeUserAction"])(
    "%s refuses to act on the admin's own account",
    async (name) => {
      signedInAs("admin");
      const [action, input] = ADMIN_ONLY[name] as [unknown, object];
      const result = await run([action, { ...input, userId: SELF }]);
      expect(result.serverError).toBe("You can't do this to your own account.");
      expect(serviceCalls()).toBe(0);
    }
  );
});

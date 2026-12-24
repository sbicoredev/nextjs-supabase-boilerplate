import { renderHook, waitFor } from "@testing-library/react";
import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "~/components/ui/toast";
import { QueryWrapper } from "~/shared/test/render-with-query";

import {
  changePasswordAction,
  updateProfileAction,
} from "../actions/profile-action";
import {
  revokeOtherSessionsAction,
  revokeSessionAction,
} from "../actions/session-action";
import { useChangePassword } from "./use-change-password";
import { useRevokeOtherSessions } from "./use-revoke-other-sessions";
import { useRevokeSession } from "./use-revoke-session";
import { useUpdateProfile } from "./use-update-profile";

vi.mock("~/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("../actions/profile-action", () => ({
  changePasswordAction: vi.fn(),
  updateProfileAction: vi.fn(),
}));
vi.mock("../actions/session-action", () => ({
  revokeOtherSessionsAction: vi.fn(),
  revokeSessionAction: vi.fn(),
}));

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>;

type Case = {
  name: string;
  useHook: () => { mutateAsync: (input?: never) => Promise<unknown> };
  action: ReturnType<typeof vi.fn>;
  input?: unknown;
  success: string;
};

const run = async (c: Case) => {
  const { result } = renderHook(c.useHook, { wrapper: QueryWrapper });
  await act(async () => {
    await result.current.mutateAsync(c.input as never);
  });
  await waitFor(() => expect(c.action).toHaveBeenCalled());
};

const successToast = (description: string) => ({
  type: "success",
  description,
});

beforeEach(() => {
  vi.mocked(toast.add).mockClear();
});

// Server Actions return failures as DATA, so the mutation always "succeeds".
// These hooks used to toast success regardless.
describe.each<Case>([
  {
    name: "useChangePassword",
    useHook: useChangePassword as unknown as Case["useHook"],
    action: mock(changePasswordAction),
    input: {
      currentPassword: "a",
      newPassword: "B1bbbbbb",
      confirmPassword: "B1bbbbbb",
    },
    success: "Password updated.",
  },
  {
    name: "useUpdateProfile",
    useHook: useUpdateProfile as unknown as Case["useHook"],
    action: mock(updateProfileAction),
    input: { name: "Ada" },
    success: "Profile updated.",
  },
])("$name (a form shows the error itself)", (c) => {
  it("toasts success when the action succeeds", async () => {
    c.action.mockResolvedValue({ data: {} });
    await run(c);
    expect(toast.add).toHaveBeenCalledWith(successToast(c.success));
  });

  it.each([
    ["a server error", { serverError: "Nope" }],
    ["validation errors", { validationErrors: { fieldErrors: {} } }],
  ])("does not claim success on %s", async (_label, result) => {
    c.action.mockResolvedValue(result);
    await run(c);
    expect(toast.add).not.toHaveBeenCalled();
  });
});

describe.each<Case>([
  {
    name: "useRevokeSession",
    useHook: useRevokeSession as unknown as Case["useHook"],
    action: mock(revokeSessionAction),
    input: { sessionId: "s1" },
    success: "Session terminated.",
  },
  {
    name: "useRevokeOtherSessions",
    useHook: useRevokeOtherSessions as unknown as Case["useHook"],
    action: mock(revokeOtherSessionsAction),
    input: undefined,
    success: "All Sessions terminated.",
  },
])("$name (no form, so it toasts the error)", (c) => {
  it("toasts success when the action succeeds", async () => {
    c.action.mockResolvedValue({ data: {} });
    await run(c);
    expect(toast.add).toHaveBeenCalledWith(successToast(c.success));
  });

  it("toasts the server error instead of claiming success", async () => {
    c.action.mockResolvedValue({ serverError: "Not allowed." });
    await run(c);
    expect(toast.add).toHaveBeenCalledWith({
      type: "error",
      description: "Not allowed.",
    });
    expect(toast.add).not.toHaveBeenCalledWith(successToast(c.success));
  });

  it("toasts a generic error for validation errors", async () => {
    c.action.mockResolvedValue({ validationErrors: {} });
    await run(c);
    expect(toast.add).toHaveBeenCalledWith({
      type: "error",
      description: "Invalid input.",
    });
  });
});

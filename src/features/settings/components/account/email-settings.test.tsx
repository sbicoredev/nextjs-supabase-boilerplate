import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "~/components/ui/toast";
import { AuthContext } from "~/contexts/auth-context";
import { renderWithQuery } from "~/shared/test/render-with-query";

import {
  confirmEmailCodeAction,
  requestEmailChangeAction,
} from "../../actions/profile-action";
import { EmailSettingsForm } from "./email-settings";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("~/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("../../actions/profile-action", () => ({
  confirmEmailCodeAction: vi.fn(),
  requestEmailChangeAction: vi.fn(),
}));

const mockAction = (fn: unknown) => fn as ReturnType<typeof vi.fn>;
const requestChange = mockAction(requestEmailChangeAction);
const confirmCode = mockAction(confirmEmailCodeAction);

const auth = {
  user: {
    id: "u1",
    name: "Ada",
    email: "ada@example.com",
    image: null,
    role: "user" as const,
    banned: false,
  },
  session: { id: "current" },
};

const CURRENT_STEP = "Code sent to ada@example.com";
const NEW_STEP = "Code sent to new@example.com";

/** Submits the new address, ending on the first code screen. */
const requestNewEmail = async () => {
  const user = userEvent.setup();
  renderWithQuery(
    <AuthContext value={auth}>
      <EmailSettingsForm />
    </AuthContext>
  );
  await user.type(screen.getByLabelText("New email"), "new@example.com");
  await user.click(screen.getByRole("button", { name: "Update email" }));
  return user;
};

const enterCode = async (
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  code: string
) => {
  await user.type(await screen.findByLabelText(label), code);
  await user.click(screen.getByRole("button", { name: "Confirm code" }));
};

beforeEach(() => {
  for (const fn of [requestChange, confirmCode]) {
    fn.mockReset();
    fn.mockResolvedValue({});
  }
  vi.mocked(toast.add).mockClear();
  router.refresh.mockClear();
});

describe("EmailSettingsForm", () => {
  it("asks for the code sent to the current address first", async () => {
    await requestNewEmail();
    expect(await screen.findByLabelText(CURRENT_STEP)).toBeInTheDocument();
    expect(requestChange).toHaveBeenCalledWith({
      newEmail: "new@example.com",
    });
  });

  it("stays on the first screen when the request fails", async () => {
    requestChange.mockResolvedValue({ serverError: "Too many requests." });
    await requestNewEmail();
    expect(await screen.findByText("Too many requests.")).toBeInTheDocument();
    expect(screen.getByLabelText("New email")).toBeInTheDocument();
  });

  it("confirms both addresses, then toasts, refreshes and resets", async () => {
    const user = await requestNewEmail();
    await enterCode(user, CURRENT_STEP, "111111");
    await enterCode(user, NEW_STEP, "222222");

    expect(await screen.findByLabelText("New email")).toHaveValue("");
    expect(confirmCode.mock.calls).toEqual([
      [{ newEmail: "new@example.com", address: "current", otp: "111111" }],
      [{ newEmail: "new@example.com", address: "new", otp: "222222" }],
    ]);
    expect(toast.add).toHaveBeenCalledWith({
      type: "success",
      description: "Email address updated.",
    });
    expect(router.refresh).toHaveBeenCalled();
  });

  it("does not move on or claim success when a code is wrong", async () => {
    confirmCode.mockResolvedValue({ serverError: "Invalid code." });
    const user = await requestNewEmail();
    await enterCode(user, CURRENT_STEP, "000000");

    expect(await screen.findByText("Invalid code.")).toBeInTheDocument();
    expect(screen.getByLabelText(CURRENT_STEP)).toBeInTheDocument();
    expect(toast.add).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("goes back to the address form on Cancel", async () => {
    const user = await requestNewEmail();
    await screen.findByLabelText(CURRENT_STEP);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.getByLabelText("New email")).toBeInTheDocument()
    );
    expect(confirmCode).not.toHaveBeenCalled();
  });
});

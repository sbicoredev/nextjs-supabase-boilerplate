import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "~/components/ui/toast";
import { getForm, renderWithQuery } from "~/shared/test/render-with-query";

import { changePasswordAction } from "../../actions/profile-action";
import { PasswordUpdateForm } from "./password-update-form";

vi.mock("~/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("../../actions/profile-action", () => ({
  changePasswordAction: vi.fn(),
}));

const action = vi.mocked(changePasswordAction) as unknown as ReturnType<
  typeof vi.fn
>;

const fill = async (current: string, next: string, confirm: string) => {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Current Password"), current);
  await user.type(screen.getByLabelText("New Password"), next);
  await user.type(screen.getByLabelText("Confirm Password"), confirm);
  return user;
};

beforeEach(() => {
  action.mockReset();
  action.mockResolvedValue({});
  vi.mocked(toast.add).mockClear();
});

describe("PasswordUpdateForm", () => {
  it("submits and confirms with a success toast", async () => {
    renderWithQuery(<PasswordUpdateForm />);
    const user = await fill("OldPass123", "NewPass123", "NewPass123");
    await user.click(screen.getByRole("button", { name: "Update" }));
    await waitFor(() =>
      expect(action).toHaveBeenCalledWith({
        currentPassword: "OldPass123",
        newPassword: "NewPass123",
        confirmPassword: "NewPass123",
      })
    );
    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledWith({
        type: "success",
        description: "Password updated.",
      })
    );
  });

  it("does NOT claim success when the server rejects the change", async () => {
    // Regression: errors arrive as data, so the mutation "succeeds" and the hook
    // used to toast "Password updated." anyway.
    action.mockResolvedValue({ serverError: "Current password is incorrect." });
    renderWithQuery(<PasswordUpdateForm />);
    const user = await fill("WrongPass1", "NewPass123", "NewPass123");
    await user.click(screen.getByRole("button", { name: "Update" }));
    expect(
      await screen.findByText("Current password is incorrect.")
    ).toBeInTheDocument();
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("accepts a current password that predates today's policy", async () => {
    renderWithQuery(<PasswordUpdateForm />);
    const user = await fill("old", "NewPass123", "NewPass123");
    await user.click(screen.getByRole("button", { name: "Update" }));
    await waitFor(() => expect(action).toHaveBeenCalled());
  });

  it("still enforces the policy on the new password and the match", async () => {
    const { container } = renderWithQuery(<PasswordUpdateForm />);
    const user = await fill("OldPass123", "weakpass", "different");
    fireEvent.submit(getForm(container));
    expect(
      await screen.findByText("Password must include an uppercase letter")
    ).toBeInTheDocument();
    expect(screen.getByText("Password not matched")).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
    expect(user).toBeDefined();
  });
});

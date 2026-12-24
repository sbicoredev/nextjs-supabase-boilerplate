import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getForm, renderWithQuery } from "~/shared/test/render-with-query";

import { signUpWithPasswordAction } from "../actions/auth-action";
import { SignUpForm } from "./signup-form";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("../actions/auth-action", () => ({
  signUpWithPasswordAction: vi.fn(),
}));

const action = vi.mocked(signUpWithPasswordAction) as unknown as ReturnType<
  typeof vi.fn
>;

const fillAll = async (confirm = "Secret123") => {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Name"), "Ada Lovelace");
  await user.type(screen.getByLabelText("Email"), "ada@example.com");
  await user.type(screen.getByLabelText("Password"), "Secret123");
  await user.type(screen.getByLabelText("Confirm Password"), confirm);
  return user;
};

beforeEach(() => {
  action.mockReset();
  action.mockResolvedValue({});
});

describe("SignUpForm", () => {
  it("renders the four fields", () => {
    renderWithQuery(<SignUpForm />);
    for (const label of ["Name", "Email", "Password", "Confirm Password"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
  });

  it("explains each rule that a new password breaks", async () => {
    const { container } = renderWithQuery(<SignUpForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Name"), "Ada Lovelace");
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "weakpass");
    await user.type(screen.getByLabelText("Confirm Password"), "weakpass");
    fireEvent.submit(getForm(container));
    expect(
      await screen.findByText("Password must include an uppercase letter")
    ).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  it("reports mismatched passwords on the confirm field", async () => {
    renderWithQuery(<SignUpForm />);
    const user = await fillAll("Different123");
    await user.click(screen.getByRole("button", { name: "Sign up" }));
    expect(
      await screen.findByText("Passwords don't match")
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm Password")).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    expect(action).not.toHaveBeenCalled();
  });

  it("submits the values when everything is valid", async () => {
    renderWithQuery(<SignUpForm />);
    const user = await fillAll();
    await user.click(screen.getByRole("button", { name: "Sign up" }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    expect(action).toHaveBeenCalledWith({
      name: "Ada Lovelace",
      email: "ada@example.com",
      password: "Secret123",
      confirmPassword: "Secret123",
    });
  });

  it("shows a server error such as a taken email", async () => {
    action.mockResolvedValue({ serverError: "User already exists." });
    renderWithQuery(<SignUpForm />);
    const user = await fillAll();
    await user.click(screen.getByRole("button", { name: "Sign up" }));
    expect(await screen.findByText("User already exists.")).toBeInTheDocument();
  });
});

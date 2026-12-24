import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getForm, renderWithQuery } from "~/shared/test/render-with-query";

import { signInWithPasswordAction } from "../actions/auth-action";
import { SignInForm } from "./signin-form";

const nav = vi.hoisted(() => ({ search: new URLSearchParams() }));

vi.mock("next/navigation", () => ({
  useSearchParams: () => nav.search,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("../actions/auth-action", () => ({
  signInWithPasswordAction: vi.fn(),
}));

const action = vi.mocked(signInWithPasswordAction) as unknown as ReturnType<
  typeof vi.fn
>;

const fill = async (email: string, password: string) => {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Password"), password);
  return user;
};

beforeEach(() => {
  action.mockReset();
  action.mockResolvedValue({});
  nav.search = new URLSearchParams();
});

describe("SignInForm", () => {
  it("renders the fields and the forgot-password link", () => {
    renderWithQuery(<SignInForm />);
    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute(
      "type",
      "password"
    );
    expect(screen.getByText("Forgot your password?")).toBeInTheDocument();
  });

  it("shows field errors and does not call the action on empty input", async () => {
    const { container } = renderWithQuery(<SignInForm />);
    fireEvent.submit(getForm(container));
    expect(
      await screen.findByText("Enter a valid email address")
    ).toBeInTheDocument();
    expect(screen.getByText("Enter your password")).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  it("submits the values (and no callback URL by default)", async () => {
    renderWithQuery(<SignInForm />);
    const user = await fill("ada@example.com", "Secret123");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    expect(action).toHaveBeenCalledWith(undefined, {
      email: "ada@example.com",
      password: "Secret123",
    });
  });

  it("does not apply the new-password policy to a login attempt", async () => {
    renderWithQuery(<SignInForm />);
    const user = await fill("ada@example.com", "weak");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(action).toHaveBeenCalled());
    expect(screen.queryByText(/must include an uppercase/u)).toBeNull();
  });

  it("forwards the callback URL from the query string", async () => {
    nav.search = new URLSearchParams({ "callback-url": "/dashboard/users" });
    renderWithQuery(<SignInForm />);
    const user = await fill("ada@example.com", "Secret123");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(action).toHaveBeenCalled());
    expect(action.mock.calls[0]?.[0]).toBe("/dashboard/users");
  });

  it("shows a server error in the alert", async () => {
    action.mockResolvedValue({ serverError: "Invalid email or password." });
    renderWithQuery(<SignInForm />);
    const user = await fill("ada@example.com", "Secret123");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      await screen.findByText("Invalid email or password.")
    ).toBeInTheDocument();
    expect(screen.getByText("Request Error")).toBeInTheDocument();
  });

  it("puts server-side validation errors on the right field", async () => {
    action.mockResolvedValue({
      validationErrors: { fieldErrors: { email: ["That email is blocked"] } },
    });
    renderWithQuery(<SignInForm />);
    const user = await fill("ada@example.com", "Secret123");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      await screen.findByText("That email is blocked")
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute(
      "aria-invalid",
      "true"
    );
  });

  it("disables the button and shows progress while the request is in flight", async () => {
    action.mockReturnValue(new Promise(() => undefined)); // never settles
    renderWithQuery(<SignInForm />);
    const user = await fill("ada@example.com", "Secret123");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      await screen.findByRole("button", { name: /Signing in/u })
    ).toBeDisabled();
  });
});

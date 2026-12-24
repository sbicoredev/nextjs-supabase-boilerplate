import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithQuery } from "~/shared/test/render-with-query";

import {
  sendVerificationOtpAction,
  verifyEmailOtpAction,
} from "../actions/auth-action";
import { VerifyEmailForm } from "./verify-email-form";

vi.mock("../actions/auth-action", () => ({
  sendVerificationOtpAction: vi.fn(),
  verifyEmailOtpAction: vi.fn(),
}));

const mockAction = (fn: unknown) => fn as ReturnType<typeof vi.fn>;
const verify = mockAction(verifyEmailOtpAction);
const resend = mockAction(sendVerificationOtpAction);

const type = async (code: string) => {
  const user = userEvent.setup();
  await user.type(screen.getByRole("textbox"), code);
  return user;
};

beforeEach(() => {
  verify.mockReset();
  verify.mockResolvedValue({});
  resend.mockReset();
  resend.mockResolvedValue({});
});

describe("VerifyEmailForm (OtpField)", () => {
  it("shows which address the code was sent to", () => {
    renderWithQuery(<VerifyEmailForm email="ada@example.com" />);
    expect(screen.getByText(/ada@example\.com/u)).toBeInTheDocument();
  });

  it("submits the email and the six digits", async () => {
    renderWithQuery(<VerifyEmailForm email="ada@example.com" />);
    const user = await type("123456");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    await waitFor(() =>
      expect(verify).toHaveBeenCalledWith({
        email: "ada@example.com",
        otp: "123456",
      })
    );
  });

  it("asks for all six digits before calling the server", async () => {
    renderWithQuery(<VerifyEmailForm email="ada@example.com" />);
    const user = await type("123");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(
      await screen.findByText("Enter the 6 digit code")
    ).toBeInTheDocument();
    expect(verify).not.toHaveBeenCalled();
  });

  it("shows a wrong-code error from the server and stays on the form", async () => {
    verify.mockResolvedValue({ serverError: "Invalid OTP." });
    renderWithQuery(<VerifyEmailForm email="ada@example.com" />);
    const user = await type("123456");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByText("Invalid OTP.")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toBeInTheDocument();
  });

  it("resends the code to the same address", async () => {
    renderWithQuery(<VerifyEmailForm email="ada@example.com" />);
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Resend/u }));
    await waitFor(() =>
      expect(resend).toHaveBeenCalledWith({
        email: "ada@example.com",
      })
    );
  });
});

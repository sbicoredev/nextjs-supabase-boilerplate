import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FormErrorAlert } from "./form-error-alert";

describe("FormErrorAlert", () => {
  it("shows the default title and the message", () => {
    render(<FormErrorAlert message="Too many requests." />);
    expect(screen.getByText("Request Error")).toBeInTheDocument();
    expect(screen.getByText("Too many requests.")).toBeInTheDocument();
  });

  it("accepts a custom title", () => {
    render(<FormErrorAlert message="m" title="Sign-in failed" />);
    expect(screen.getByText("Sign-in failed")).toBeInTheDocument();
  });
});

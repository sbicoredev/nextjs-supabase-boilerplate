import { describe, expect, it } from "vitest";

import {
  actionErrorMessage,
  actionFailed,
  INVALID_INPUT_MESSAGE,
} from "./action-result";

describe("actionFailed", () => {
  it("is false for success and for an empty result", () => {
    expect(actionFailed(undefined)).toBe(false);
    expect(actionFailed({})).toBe(false);
  });
  it("is true for server and validation errors", () => {
    expect(actionFailed({ serverError: "boom" })).toBe(true);
    expect(actionFailed({ validationErrors: { fieldErrors: {} } })).toBe(true);
  });
});

describe("actionErrorMessage", () => {
  it("prefers the server error, then falls back to a generic message", () => {
    expect(actionErrorMessage({ serverError: "Nope" })).toBe("Nope");
    expect(actionErrorMessage({ validationErrors: {} })).toBe(
      INVALID_INPUT_MESSAGE
    );
    expect(actionErrorMessage({ data: 1 })).toBeUndefined();
    expect(actionErrorMessage(undefined)).toBeUndefined();
  });
});

import { describe, expect, it } from "vitest";

import { hasFreshSignIn } from "./fresh-sign-in";

const NOW = 1_000_000;

describe("hasFreshSignIn", () => {
  it("accepts a recent sign-in, whichever entry is newest", () => {
    expect(
      hasFreshSignIn([{ method: "oauth", timestamp: NOW - 60 }], NOW)
    ).toBe(true);
    expect(
      hasFreshSignIn(
        [
          { method: "oauth", timestamp: NOW - 999_999 },
          { method: "otp", timestamp: NOW - 10 },
        ],
        NOW
      )
    ).toBe(true);
  });

  it("rejects an old sign-in", () => {
    expect(hasFreshSignIn([{ timestamp: NOW - 90_000 }], NOW)).toBe(false);
  });

  it("fails closed on missing or malformed data (the old NaN case)", () => {
    for (const amr of [
      undefined,
      null,
      [],
      ["password"],
      [{ method: "oauth" }],
      [{ timestamp: "soon" }],
      [{ timestamp: Number.NaN }],
      [{ timestamp: NOW + 100_000 }],
    ]) {
      expect(hasFreshSignIn(amr, NOW), JSON.stringify(amr)).toBe(false);
    }
  });
});

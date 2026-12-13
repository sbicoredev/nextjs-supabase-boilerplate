import { describe, expect, it } from "vitest";

import { notificationIdSchema, updatePreferencesSchema } from "./schemas";

describe("notification schemas", () => {
  it("requires a UUID notification id", () => {
    expect(
      notificationIdSchema.safeParse({ id: crypto.randomUUID() }).success
    ).toBe(true);
    expect(notificationIdSchema.safeParse({ id: "abc" }).success).toBe(false);
  });

  it("validates preferences and never accepts a userId", () => {
    const valid = {
      type: "mentions",
      mobile: false,
      communicationEmails: true,
      socialEmails: false,
      marketingEmails: false,
    };
    expect(updatePreferencesSchema.safeParse(valid).success).toBe(true);
    expect(
      updatePreferencesSchema.safeParse({ ...valid, type: "sms" }).success
    ).toBe(false);
    // userId comes from the session, so a client-sent one is stripped.
    expect(
      updatePreferencesSchema.parse({ ...valid, userId: "someone-else" })
    ).not.toHaveProperty("userId");
  });
});

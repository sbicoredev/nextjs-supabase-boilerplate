import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// Runs the REAL regex from .husky/pre-commit through `grep -E`, exactly as the
// hook does, so the test can't drift from the hook.
const hook = readFileSync(".husky/pre-commit", "utf8");
const regex = hook.match(/^BRANCH_REGEX="(.*)"$/mu)?.[1];

const allowed = (branch: string) => {
  try {
    execFileSync("grep", ["-qE", regex ?? "", "-"], { input: branch });
    return true;
  } catch {
    return false;
  }
};

describe("pre-commit branch name regex", () => {
  it("was found in the hook", () => {
    expect(regex).toBeTruthy();
  });

  it.each([
    "main",
    "HEAD",
    "feature/user-auth",
    "bugfix/fix-login-error",
    "docs/add-api-instructions",
    "chore/x1",
  ])("allows %s", (branch) => {
    expect(allowed(branch)).toBe(true);
  });

  it.each([
    "maintenance", // an unanchored `main` used to let these through
    "domain-fix",
    "mainline",
    "fix/foo",
    "release/1.0",
    "feature/-bad",
    "feature/",
    "feature/UPPER space",
  ])("rejects %s", (branch) => {
    expect(allowed(branch)).toBe(false);
  });
});

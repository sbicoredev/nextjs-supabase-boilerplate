// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const config = readFileSync(".rev-dep.config.jsonc", "utf-8");
const features = readdirSync("src/features", { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

describe("dependency rules", () => {
  // rev-dep has no "every other feature" glob, so each one is listed by hand
  // and a new feature would otherwise be free to import other features' internals.
  it.each(features)("has a module boundary for features/%s", (feature) => {
    expect(config).toContain(`"pattern": "src/features/${feature}/**/*"`);
  });
});

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../../..");
const ID_SELECTOR = /locator\(\s*["']#([\w-]+)["']\s*\)/gu;
const SOURCE_FILE = /\.tsx?$/u;

function filesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesIn(full) : [full];
  });
}

/**
 * The e2e specs need a browser and the local Supabase stack, so they are not run
 * on every change. This keeps the cheapest part honest: an `#id` a spec looks up
 * must still exist in the source (a refactor once renamed two of them).
 */
describe("e2e selectors", () => {
  const source = filesIn(path.join(root, "src"))
    .filter((file) => SOURCE_FILE.test(file) && !file.includes(".test."))
    .map((file) => readFileSync(file, "utf8"))
    .join("\n");

  const ids = filesIn(path.join(root, "e2e"))
    .filter((file) => SOURCE_FILE.test(file))
    .flatMap((file) => [...readFileSync(file, "utf8").matchAll(ID_SELECTOR)])
    .map((match) => match[1]);

  it("finds the ids the specs rely on", () => {
    expect(ids.length).toBeGreaterThan(3);
  });

  it.each([...new Set(ids)])("#%s exists in src", (id) => {
    expect(source).toContain(`id="${id}"`);
  });
});

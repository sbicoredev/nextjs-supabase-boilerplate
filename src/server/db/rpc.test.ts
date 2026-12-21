import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../../..");
const FUNCTION_CALL = /private\.([a-z_]+)\(/gu;
const FUNCTION_DEFINITION =
  /create (?:or replace )?function private\.([a-z_]+)\(/gu;
const SOURCE_FILE = /\.tsx?$/u;
const PRIVATE_SQL = /sql`[^`]*private\./u;

const names = (text: string, pattern: RegExp) =>
  new Set([...text.matchAll(pattern)].map((match) => match[1]));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(full);
    }
    return SOURCE_FILE.test(entry.name) && !entry.name.includes(".test.")
      ? [full]
      : [];
  });
}

describe("rpc wrappers", () => {
  it("only call private.* functions that a migration defines", () => {
    const rpc = readFileSync(path.join(root, "src/server/db/rpc.ts"), "utf8");
    const migrationsDir = path.join(root, "supabase/migrations");
    const sql = readdirSync(migrationsDir)
      .filter((file) => file.endsWith(".sql"))
      .map((file) => readFileSync(path.join(migrationsDir, file), "utf8"))
      .join("\n");
    const used = names(rpc, FUNCTION_CALL);
    const defined = names(sql, FUNCTION_DEFINITION);
    expect(used.size).toBeGreaterThan(5);
    for (const name of used) {
      expect(
        defined,
        `private.${name} is not defined in any migration`
      ).toContain(name);
    }
  });

  it("is the only TypeScript file that writes private.* SQL", () => {
    const rpcFile = path.join("db", "rpc.ts");
    const offenders = sourceFiles(path.join(root, "src")).filter(
      (file) =>
        !file.endsWith(rpcFile) && PRIVATE_SQL.test(readFileSync(file, "utf8"))
    );
    expect(offenders).toEqual([]);
  });
});

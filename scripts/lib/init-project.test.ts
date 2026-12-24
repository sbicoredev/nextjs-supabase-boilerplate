import { describe, expect, it } from "vitest";

import type { FileSystem, InitOptions } from "./init-project";
import {
  applyRules,
  buildRules,
  TEMPLATE_SLUG,
  validate,
} from "./init-project";

const base: InitOptions = {
  slug: "my-app",
  name: "My App",
  year: 2027,
};

/** An in-memory repository with the lines each rule looks for. */
function repo(): FileSystem & { files: Map<string, string> } {
  const files = new Map<string, string>([
    [
      "package.json",
      `{"name": "${TEMPLATE_SLUG}", "x": "docker build -t ${TEMPLATE_SLUG} ."}`,
    ],
    [
      "Makefile",
      `IMAGE ?= ${TEMPLATE_SLUG}\nNEXT_PUBLIC_APP_NAME ?= Startline`,
    ],
    [
      "docker-compose.yaml",
      `name: \${APP_PREFIX:-${TEMPLATE_SLUG}}-app\nStartline`,
    ],
    [
      ".env.example",
      `NEXT_PUBLIC_APP_NAME=Startline\n# APP_PREFIX=${TEMPLATE_SLUG}`,
    ],
    [".github/workflows/ci.yaml", `tag: ${TEMPLATE_SLUG}\nAPP: Startline`],
    ["supabase/config.jsonc", `"project_id": "${TEMPLATE_SLUG}"`],
    ["Dockerfile", "ARG NEXT_PUBLIC_APP_NAME=Startline"],
    [
      "src/configs/site-config.ts",
      `const name = x ?? "Startline";\n  owner: { name },\n  links: {},\n  legal: {},`,
    ],
    [
      "LICENSE",
      "MIT License\n\nCopyright (c) 2026 Original Author\n\nPermission",
    ],
    [
      "SECURITY.md",
      "on this repository.\n\n> **Forking this template?** Replace this section.\n> Second line.\n\nTell us what you found.",
    ],
  ]);
  return {
    files,
    read: (file) => files.get(file) ?? null,
    write: (file, content) => void files.set(file, content),
  };
}

describe("validate", () => {
  it("accepts good input and explains bad input", () => {
    expect(validate(base)).toEqual([]);
    expect(validate({ ...base, slug: "My App" })).toHaveLength(1);
    expect(validate({ ...base, name: " " })).toHaveLength(1);
    expect(
      validate({ ...base, repo: "github.com/x/y", securityEmail: "nope" })
    ).toHaveLength(2);
  });
});

describe("init:project rules", () => {
  it("renames the slug and brand everywhere and leaves no template name behind", () => {
    const fileSystem = repo();
    applyRules(buildRules(base), fileSystem);
    for (const [file, content] of fileSystem.files) {
      if (file === "LICENSE" || file === "SECURITY.md") {
        continue;
      }
      expect(content, file).not.toContain(TEMPLATE_SLUG);
      expect(content, file).not.toMatch(/\bStartline\b/u);
    }
    expect(fileSystem.files.get("package.json")).toContain('"name": "my-app"');
    expect(fileSystem.files.get(".env.example")).toContain(
      "NEXT_PUBLIC_APP_NAME=My App"
    );
  });

  it("sets the owner and repository in the site config, safely quoted", () => {
    const fileSystem = repo();
    applyRules(
      buildRules({
        ...base,
        owner: 'Jane "JD" $1 Doe',
        ownerUrl: "https://jane.dev",
        repo: "https://github.com/jane/my-app",
      }),
      fileSystem
    );
    const config = fileSystem.files.get("src/configs/site-config.ts") ?? "";
    expect(config).toContain(
      'owner: { name: "Jane \\"JD\\" $1 Doe", url: "https://jane.dev" }'
    );
    expect(config).toContain('repoUrl: "https://github.com/jane/my-app"');
  });

  it("adds a copyright holder without removing the original notice", () => {
    const fileSystem = repo();
    applyRules(
      buildRules({ ...base, licenseHolder: "My Company" }),
      fileSystem
    );
    const license = fileSystem.files.get("LICENSE") ?? "";
    expect(license).toContain("Copyright (c) 2026 Original Author");
    expect(license).toContain("Copyright (c) 2027 My Company");
  });

  it("sets the security contact", () => {
    const fileSystem = repo();
    applyRules(
      buildRules({ ...base, securityEmail: "sec@my.app" }),
      fileSystem
    );
    expect(fileSystem.files.get("SECURITY.md")).toBe(
      "on this repository.\n\nYou can also email sec@my.app.\n\nTell us what you found."
    );
  });

  it("writes nothing on a dry run, and reports match counts", () => {
    const fileSystem = repo();
    const before = new Map(fileSystem.files);
    const results = applyRules(buildRules(base), fileSystem, { dryRun: true });
    expect(fileSystem.files).toEqual(before);
    expect(results.every((result) => result.matches > 0)).toBe(true);
  });

  it("is safe to run twice: the second run matches nothing and changes nothing", () => {
    const fileSystem = repo();
    applyRules(buildRules(base), fileSystem);
    const after = new Map(fileSystem.files);
    const second = applyRules(buildRules(base), fileSystem);
    expect(second.every((result) => result.matches === 0)).toBe(true);
    expect(fileSystem.files).toEqual(after);
  });

  it("copes with a missing file", () => {
    const fileSystem = repo();
    fileSystem.files.delete("Dockerfile");
    const results = applyRules(buildRules(base), fileSystem);
    expect(results.find((r) => r.rule.file === "Dockerfile")?.matches).toBe(0);
  });
});

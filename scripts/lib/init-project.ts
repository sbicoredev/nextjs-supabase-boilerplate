/**
 * The rules behind `pnpm init:project`: what a fork changes to make the
 * template its own. Pure functions over strings, so they are easy to test; the
 * CLI in ../init-project.ts only reads and writes the files.
 */

export const TEMPLATE_SLUG = "nextjs-supabase-boilerplate";
export const TEMPLATE_BRAND = "Acme";

export type InitOptions = {
  /** npm package / Docker image / compose prefix, e.g. "my-app". */
  slug: string;
  /** Display name, e.g. "My App". */
  name: string;
  /** Who the footer and metadata credit. */
  owner?: string;
  ownerUrl?: string;
  /** Source repository URL: enables the GitHub buttons. */
  repo?: string;
  /** Added as a copyright holder in LICENSE (the original notice stays). */
  licenseHolder?: string;
  securityEmail?: string;
  year: number;
};

export type Rule = {
  file: string;
  description: string;
  find: RegExp;
  /** Taken literally. A function receives the regex's capture groups. */
  replace: string | ((groups: string[]) => string);
};

const SLUG = /^[a-z][a-z0-9-]{0,62}$/u;
const URL_LIKE = /^https?:\/\/\S+$/u;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const LICENSE_LINE = /^(Copyright \(c\) \d{4} .+)$/mu;
const SECURITY_NOTICE =
  /^> \*\*Forking this template\?\*\*[^\n]*(?:\n> [^\n]*)*/mu;

const literal = (text: string) =>
  new RegExp(text.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&"), "gu");
const jsString = (value: string) => JSON.stringify(value);

export function validate(options: InitOptions): string[] {
  const errors: string[] = [];
  if (!SLUG.test(options.slug)) {
    errors.push(
      "--slug must be lowercase letters, digits and dashes, starting with a letter (e.g. my-app)."
    );
  }
  if (!options.name.trim()) {
    errors.push('--name is required (e.g. "My App").');
  }
  for (const [flag, value] of [
    ["--repo", options.repo],
    ["--owner-url", options.ownerUrl],
  ] as const) {
    if (value && !URL_LIKE.test(value)) {
      errors.push(`${flag} must be an http(s) URL.`);
    }
  }
  if (options.securityEmail && !EMAIL.test(options.securityEmail)) {
    errors.push("--security-email must be an email address.");
  }
  return errors;
}

const SLUG_FILES = [
  "package.json",
  "Makefile",
  "docker-compose.yaml",
  ".env.example",
  ".github/workflows/ci.yaml",
  "supabase/config.jsonc",
];

const BRAND_FILES = [
  ".env.example",
  "Makefile",
  "docker-compose.yaml",
  "Dockerfile",
  ".github/workflows/ci.yaml",
  "src/configs/site-config.ts",
];

export function buildRules(options: InitOptions): Rule[] {
  const rules: Rule[] = [
    ...SLUG_FILES.map((file) => ({
      file,
      description: `project slug → ${options.slug}`,
      find: literal(TEMPLATE_SLUG),
      replace: options.slug,
    })),
    ...BRAND_FILES.map((file) => ({
      file,
      description: `app name → ${options.name}`,
      find: new RegExp(`\\b${TEMPLATE_BRAND}\\b`, "gu"),
      replace: options.name,
    })),
  ];

  const ownerName = options.owner?.trim();
  if (ownerName) {
    const url = options.ownerUrl ? `, url: ${jsString(options.ownerUrl)}` : "";
    rules.push({
      file: "src/configs/site-config.ts",
      description: "footer and metadata owner",
      find: /owner: \{ name \}/u,
      replace: `owner: { name: ${jsString(ownerName)}${url} }`,
    });
  }
  if (options.repo) {
    rules.push({
      file: "src/configs/site-config.ts",
      description: "repository URL (shows the GitHub buttons)",
      find: /^(\s*)links: \{\},/mu,
      replace: ([indent]) =>
        `${indent}links: {},\n${indent}repoUrl: ${jsString(options.repo ?? "")},`,
    });
  }
  if (options.licenseHolder) {
    rules.push({
      file: "LICENSE",
      description:
        "add copyright holder (the original notice stays, as MIT requires)",
      find: LICENSE_LINE,
      replace: ([line]) =>
        `${line}\nCopyright (c) ${options.year} ${options.licenseHolder}`,
    });
  }
  if (options.securityEmail) {
    rules.push({
      file: "SECURITY.md",
      description: "security contact (replaces the fork notice)",
      find: SECURITY_NOTICE,
      replace: `You can also email ${options.securityEmail}.`,
    });
  }
  return rules;
}

export type RuleResult = { rule: Rule; matches: number };

export type FileSystem = {
  read: (file: string) => string | null;
  write: (file: string, content: string) => void;
};

/**
 * Applies every rule. A rule that matches nothing is reported, not an error:
 * the repository may already have been initialized, or a file removed.
 * String replacements are literal (no `$1` patterns), so names with `$` are safe.
 */
export function applyRules(
  rules: Rule[],
  fileSystem: FileSystem,
  { dryRun = false }: { dryRun?: boolean } = {}
): RuleResult[] {
  const contents = new Map<string, string>();
  const results: RuleResult[] = [];
  for (const rule of rules) {
    const current = contents.get(rule.file) ?? fileSystem.read(rule.file);
    if (current === null) {
      results.push({ rule, matches: 0 });
      continue;
    }
    let matches = 0;
    const next = current.replace(rule.find, (...args) => {
      matches += 1;
      const { replace } = rule;
      if (typeof replace === "string") {
        return replace;
      }
      // Arguments are: match, ...capture groups, offset, string.
      return replace(args.slice(1, -2) as string[]);
    });
    contents.set(rule.file, next);
    results.push({ rule, matches });
  }
  if (!dryRun) {
    for (const [file, content] of contents) {
      fileSystem.write(file, content);
    }
  }
  return results;
}

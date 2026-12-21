import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import type { InitOptions } from "./lib/init-project";
import { applyRules, buildRules, validate } from "./lib/init-project";

const USAGE = `Make this template yours.

  pnpm init:project --slug my-app --name "My App" [options]

Required
  --slug <slug>             npm package, Docker image and compose prefix (my-app)
  --name <name>             display name, in the UI, metadata and manifest

Options
  --owner <name>            who the footer and metadata credit
  --owner-url <url>         link for the owner's name
  --repo <url>              source repository (shows the GitHub buttons)
  --license-holder <name>   add a copyright line to LICENSE (the original stays)
  --security-email <email>  security contact in SECURITY.md
  --dry-run                 show what would change, write nothing
  --help
`;

const { values } = parseArgs({
  options: {
    slug: { type: "string" },
    name: { type: "string" },
    owner: { type: "string" },
    "owner-url": { type: "string" },
    repo: { type: "string" },
    "license-holder": { type: "string" },
    "security-email": { type: "string" },
    "dry-run": { type: "boolean", default: false },
    help: { type: "boolean", default: false },
  },
});

if (values.help) {
  console.log(USAGE);
  process.exit(0);
}

const options: InitOptions = {
  slug: values.slug ?? "",
  name: values.name ?? "",
  owner: values.owner,
  ownerUrl: values["owner-url"],
  repo: values.repo,
  licenseHolder: values["license-holder"],
  securityEmail: values["security-email"],
  year: new Date().getFullYear(),
};

const errors = validate(options);
if (errors.length > 0) {
  console.error(errors.map((error) => `✗ ${error}`).join("\n"), "\n");
  console.error(USAGE);
  process.exit(1);
}

const root = path.resolve(import.meta.dirname, "..");
const results = applyRules(
  buildRules(options),
  {
    read: (file) => {
      const full = path.join(root, file);
      return existsSync(full) ? readFileSync(full, "utf8") : null;
    },
    write: (file, content) => writeFileSync(path.join(root, file), content),
  },
  { dryRun: values["dry-run"] }
);

for (const { rule, matches } of results) {
  const mark = matches > 0 ? "✓" : "·";
  const note = matches > 0 ? `${matches}×` : "no match (already done?)";
  console.log(`${mark} ${rule.file.padEnd(32)} ${rule.description}  [${note}]`);
}
console.log(values["dry-run"] ? "\nDry run: nothing was written." : "\nDone.");
console.log(`
Still yours to do:
  • src/configs/site-config.ts: legal.termsUrl / privacyUrl, links, footerLinks, xHandle
  • Replace the logo (src/shared/components/logo.tsx), public/ icons and opengraph-image.png
  • Edit the landing page copy (src/app/(site)/page.tsx)
  • Create your Supabase project and follow docs/operations/deployment.md
  • pnpm install && pnpm check && pnpm test`);

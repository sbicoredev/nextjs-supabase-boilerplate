# Writing docs

How to keep `docs/` useful and accurate.

## Principles

- **Docs change with code.** If a pull request changes behaviour, configuration,
  commands or structure, it updates the page that describes it, in the same PR.
- **One home per fact.** Describe something fully in one page and link to it from
  elsewhere. Environment variables live in
  [the reference](../reference/environment-variables.md), and other pages link there.
- **Explain why.** The code shows what. Docs record the reasoning, the trade-off and
  the failure you'll see if you get it wrong.
- **Point at source files** with paths in backticks (`src/proxy.ts`). Paths are
  relative to the repository root.
- **Show commands and code that work.** Copy them from a real run.
- **Write like a person.** Use plain words, short sentences and "you". Skip filler,
  and say what something does before how it works.

## Where things go

| Folder             | Purpose                                                | Voice                    |
| ------------------ | ------------------------------------------------------ | ------------------------ |
| `getting-started/` | Orientation and first run                              | tutorial                 |
| `architecture/`    | How and why the system works                           | explanation              |
| `guides/`          | Step-by-step tasks ("add a feature", "add a provider") | how-to                   |
| `reference/`       | Lookup tables: variables, scripts, routes, schema      | dry, complete, scannable |
| `operations/`      | Running it: deploy, Docker, CI, security, monitoring   | runbook                  |
| `contributing/`    | Working on the repository itself                       | process                  |

Keep each page to one purpose. If a guide turns into an explanation, move the
explanation to `architecture/` and link to it.

## Format

- Use plain Markdown (CommonMark plus GitHub tables). No MDX, no custom components.
- Use one `# H1` per file, matching the file's topic, followed by a one or two line
  summary.
- Write headings in sentence case, and don't skip levels.
- **Link between pages with relative links** (`../guides/testing.md`), with `#anchors`
  where useful. Never use absolute GitHub URLs for in-repo pages.
- Give fenced code blocks a language (`bash`, `ts`, `tsx`, `sql`, `json`, `yaml`).
  Diagrams use `mermaid`.
- Use tables for reference data, prose for reasoning and checklists for procedures
  people tick off.
- Use [Mermaid](https://mermaid.js.org) diagrams when a picture explains a flow or a
  relationship faster than a paragraph, such as a request path, a sequence of calls or
  a schema. GitHub renders them. Keep each diagram small, quote node labels that
  contain punctuation, and keep the text version of the facts nearby.
- Name files in kebab-case, lowercase.

## Adding a page

1. Create it in the right folder.
2. Link it from [`docs/README.md`](../README.md).
3. Link to it from the pages that should lead there.
4. Run the link check below.

## Checking links

Docs rely on relative links and heading anchors, which break silently when files or
headings are renamed. Before committing docs changes, check that every relative link
points to an existing file, and that every `#anchor` matches a heading (GitHub
lowercases the heading, drops punctuation and joins words with hyphens). Any Markdown
link checker works. This one-off Node snippet checks the **file** part of each link.
Check anchors by eye or with a dedicated tool:

```bash
node --input-type=module -e '
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : p.endsWith(".md") ? [p] : [];
});
let bad = 0;
for (const file of walk("docs")) {
  const text = readFileSync(file, "utf8");
  for (const [, target] of text.matchAll(/\]\(([^)#\s]+)(#[^)]*)?\)/g)) {
    if (/^(https?:|mailto:)/.test(target)) continue;
    if (!existsSync(resolve(dirname(file), target))) {
      console.log(`${file}: broken link ${target}`);
      bad++;
    }
  }
}
process.exit(bad ? 1 : 0);
'
```

## Keeping it accurate

When you change one of these, update the matching page:

| You changed                          | Update                                                                                       |
| ------------------------------------ | -------------------------------------------------------------------------------------------- |
| `src/shared/env/*` or `.env.example` | [Environment variables](../reference/environment-variables.md)                               |
| `package.json` scripts               | [Scripts](../reference/scripts.md), [Makefile](../reference/makefile.md)                     |
| `Makefile` targets                   | [Makefile](../reference/makefile.md)                                                         |
| Routes, redirects or the proxy       | [Routes](../reference/routes.md)                                                             |
| A server action or schema            | [Server actions catalogue](../reference/server-actions.md)                                   |
| Tables or migrations                 | [Database schema](../reference/database-schema.md)                                           |
| Rate limits, fail mode, IP handling  | [Rate limiting](../architecture/rate-limiting.md), [Deployment](../operations/deployment.md) |
| Auth flows or session policy         | [Authentication](../architecture/authentication.md)                                          |
| Dockerfile or compose                | [Docker](../operations/docker.md)                                                            |
| `.github/workflows/ci.yaml`          | [CI/CD](../operations/ci-cd.md)                                                              |
| Headers or the CSP                   | [Security](../operations/security.md)                                                        |

## Docs and the Docker build

`.dockerignore` excludes `docs/` and every `*.md` file, so documentation never enters
the build context or the image, and editing docs doesn't invalidate image layers.

## Formatting on commit

`lint-staged` runs `ultracite fix` on staged `.md` files too. If it rewrites a file,
stage the result and commit again.

# Make it yours

A fresh clone is deliberately neutral: no personal links, no borrowed identity, no
pages that go nowhere. This page is the checklist for turning it into your product.

## 1. Rename it (one command)

```bash
pnpm init:project --slug my-app --name "My App" \
  --owner "Jane Doe" --owner-url https://jane.dev \
  --repo https://github.com/jane/my-app \
  --license-holder "Jane Doe" --security-email security@my.app
```

Add `--dry-run` first to see what it would change. It updates:

| What                                | Where                                                                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Project slug (package, image, etc.) | `package.json` (name and docker scripts), `Makefile`, `docker-compose.yaml`, `.env.example`, CI, `supabase/config.jsonc` |
| App name                            | `.env.example`, `Makefile`, compose, `Dockerfile`, CI, the default in `site-config.ts`                                   |
| Footer and metadata owner           | `src/configs/site-config.ts` (`owner`)                                                                                   |
| Repository URL                      | `site-config.ts` (`repoUrl`), which enables the "Star on GitHub" buttons                                                 |
| Copyright holder                    | `LICENSE`: **adds** your line. The original notice stays, because MIT requires it                                        |
| Security contact                    | `SECURITY.md`                                                                                                            |

It is safe to run twice (a rule that no longer matches is reported, not an error),
and string values are written literally, so names with quotes or `$` are fine.

## 2. Fill in `src/configs/site-config.ts`

Everything optional is left out until you set it:

- `links` (`github`, `x`, `linkedin`, `email`): social icons in the footer and the X
  link in the header. None set means none shown.
- `legal.termsUrl` / `legal.privacyUrl`: the "By clicking continue, you agree to…"
  notice on the sign-in and sign-up pages. Set at least one before launch; with none,
  the notice is not shown.
- `footerLinks`: the footer navigation (empty by default).
- `xHandle`: `twitter:site` and `twitter:creator`.
- `description`: the default page description.

## 3. Replace the brand assets

The logo (`src/shared/components/logo.tsx`), the icons and `opengraph-image.png` in
`public/` and the landing page copy in `src/app/(site)/page.tsx`.

## 4. Set up the services

Create the hosted Supabase project and Redis, then follow
[Deployment](../operations/deployment.md): the "Auth settings to match" section is
the one that is easy to miss, because `supabase/config.jsonc` only configures the
_local_ stack.

## 5. Check before you ship

```bash
pnpm check && pnpm test && pnpm build
pnpm test:e2e      # needs the local Supabase stack
```

`pnpm audit --prod` should stay clean; CI runs it on every pull request.

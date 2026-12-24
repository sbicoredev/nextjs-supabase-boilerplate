# Code conventions

The rules this codebase follows, and the reasoning behind them. TypeScript and Biome
enforce most of them, and code review covers the rest.

## Tooling

- **Formatter and linter:** Biome through [Ultracite](https://www.ultracite.ai).
  `pnpm lint` checks and `pnpm lint:fix` repairs. It uses 2 spaces, 80 columns and
  LF.
- **TypeScript:** strict mode plus `noUncheckedIndexedAccess`, `noUnusedLocals`,
  `noUnusedParameters`, `noImplicitReturns` and more. Treat the type checker as a
  reviewer. See
  [Configuration files](../reference/configuration-files.md#typescript-tsconfigjson).
- **Imports** are ordered automatically: Node and URL imports, packages, `~/`
  aliases, then relative paths, with blank lines between groups.

## Structure

- **Feature folders** live under `src/features`, with the same internal layout every
  time. See [Project structure](../getting-started/project-structure.md).
- **Routes stay thin.** `src/app` contains routing, metadata and guards. Logic goes in
  services and hooks.
- **Barrels are the public API of a feature.** They're client-safe and carry a
  `biome-ignore` comment explaining that. Don't add barrels elsewhere.
- **Prefer deep imports for server code**: `~/features/x/server/x-service`.
- **Use path aliases** instead of long relative paths across folders.
- **Forms use the shared field components.** See [Forms](../guides/forms.md).
- **`pnpm deps:check` enforces the layers.** See
  [Dependency rules](../architecture/dependency-rules.md).

## Server code

1. Start modules that must not reach the browser with `import "server-only"`.
2. The user's id comes from `ctx.user.id`. No `userId` in input schemas.
3. Repositories take the owner id as a parameter and use it in every `WHERE`.
4. Validate all action input with Zod, and put the schemas in `schemas.ts`.
5. Throw `ActionError` for expected failures with a user-safe message. Let everything
   else bubble up so it's reported and masked.
6. Every action has `.metadata({ actionName })`.
7. Don't log secrets, inputs, OTPs or personal data. Log structured JSON.
8. Read configuration from `serverEnv` / `clientEnv`, not `process.env`.
9. Validate user-supplied redirect targets with `getSafeRedirectPath`.
10. Don't decide security in `proxy.ts`. It's an optimization and a redirect, and the
    real checks belong in guards and the action client.

Code that runs at import time must not rely on environment schema defaults, because
builds run with `SKIP_ENV_VALIDATION=1`. Create such objects lazily, as
`src/server/rate-limit/policies.ts` does.

## Client code

- Fetch and mutate with TanStack Query hooks that call actions. Turn `serverError`
  into a thrown `Error` so the global toast fires.
- Use `meta: { skipGlobalHandler: true }` for background polling that shouldn't
  toast.
- Put request-scoped state (cookies, headers) only in route-group layouts that
  already need it. The root layout stays free of `cookies()` and `headers()`.
- Use logical Tailwind utilities (`ms-*`, `me-*`, `ps-*`) so RTL works.
- Biome's Tailwind rule sorts class names. Use `cn()` to merge them.
- The shadcn components in `src/shared/components/ui` are generated. Customize them
  sparingly and mention it in the PR.

## Tests

- Put unit tests next to the code, named `*.test.ts(x)`.
- Extract pure logic so it can be tested without mocks.
- Use stable selectors in e2e tests. See [Testing](../guides/testing.md).

## Comments

Comments explain **why**, not what. The codebase has long comments on security and
rendering decisions (why the CSP is static, why the proxy isn't a security gate, why
limiters are lazy). Keep that habit, and update the comment when the reason changes.

## Naming

| Thing            | Convention                                                                   |
| ---------------- | ---------------------------------------------------------------------------- |
| Files            | kebab-case: `notification-service.ts`, `user-menu.tsx`                       |
| React components | PascalCase                                                                   |
| Hooks            | `use-xyz.ts` exporting `useXyz`                                              |
| Server actions   | `xyzAction`, in `actions/<feature>-action.ts`                                |
| Zod schemas      | `xyzSchema`, with `type XyzInput = z.infer<...>`                             |
| Constants        | `UPPER_SNAKE_CASE` for sets of values (`ROLES`)                              |
| Database         | snake_case columns, singular table names                                     |
| Branches         | `<type>/<description>`, see [workflow](development-workflow.md#branch-names) |

## Biome suppressions

When you knowingly break a rule, use `// biome-ignore <rule>: <reason>` with a real
reason, not "explain". Prefer fixing the code.

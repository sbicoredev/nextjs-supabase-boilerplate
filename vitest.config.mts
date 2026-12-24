import path from "node:path";
import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// NOT `const { dirname } = import.meta`: Vite bundles this config into
// node_modules/.vite-temp first, and a destructured import.meta.dirname then
// points at that temp folder, silently breaking every alias below. Vite does
// rewrite `import.meta.url` to the real file, so derive the directory from it.
const dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Mirrors tsconfig.json's "paths" exactly — vitest doesn't read
    // tsconfig path mappings on its own, so these can silently drift
    // apart. More specific aliases must come before the `~/*` catch-all
    // (Vite/Vitest picks the first match).
    alias: {
      // `server-only` throws outside a Next.js server bundle; stub it so
      // server modules (rate limiting, services) can be unit tested.
      "server-only": path.resolve(dirname, "./vitest.server-only.ts"),
      "~/components": path.resolve(dirname, "./src/shared/components"),
      "~/constants": path.resolve(dirname, "./src/shared/constants"),
      "~/contexts": path.resolve(dirname, "./src/shared/contexts"),
      "~/domain": path.resolve(dirname, "./src/shared/domain"),
      "~/env": path.resolve(dirname, "./src/shared/env"),
      "~/hooks": path.resolve(dirname, "./src/shared/hooks"),
      "~/lib": path.resolve(dirname, "./src/shared/lib"),
      "~/utils": path.resolve(dirname, "./src/shared/utils"),
      "~/widgets": path.resolve(dirname, "./src/widgets"),
      "~": path.resolve(dirname, "./src"),
    },
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    // e2e/**/*.spec.ts are Playwright tests (run via `pnpm test:e2e`, a
    // separate runner) — without this, vitest's default test-file glob
    // (**/*.spec.ts) picks them up too and fails importing "@playwright/test".
    exclude: ["**/node_modules/**", "**/e2e/**"],
    // Placeholder env so modules that import ~/env/* can load; validation is
    // skipped, the values just have to exist.
    env: {
      SKIP_ENV_VALIDATION: "1",
      NEXT_PUBLIC_APP_URL: "http://localhost:3000",
      NEXT_PUBLIC_APP_NAME: "Startline",
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov", "html"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.d.ts",
        "src/shared/components/ui/**",
        "src/shared/env/**",
        "src/proxy.ts",
        "src/instrumentation.ts",
      ],
      // A floor just under what the suite reaches today, so CI catches a drop.
      // Raise these as tests are added; never lower them to get a build green.
      thresholds: {
        statements: 33,
        branches: 29,
        functions: 26,
        lines: 33,
      },
    },
  },
});

import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Components call `useRouter()` (via `useServerAction`), which throws outside
// a mounted Next.js App Router. Tests that care about navigation override this
// with their own `vi.mock("next/navigation", ...)`.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
  }),
}));

// jsdom doesn't implement elementFromPoint, which `input-otp` calls on focus.
// (Files marked `@vitest-environment node` have no `document` at all.)
if (typeof document !== "undefined" && !document.elementFromPoint) {
  document.elementFromPoint = () => null;
}

afterEach(() => {
  cleanup();
});

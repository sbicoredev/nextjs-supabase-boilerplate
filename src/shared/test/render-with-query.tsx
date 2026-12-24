import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { RenderOptions } from "@testing-library/react";
import { render } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

/** A fresh client per test: no retries, no cache shared between tests. */
const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

export const QueryWrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={createTestQueryClient()}>
    {children}
  </QueryClientProvider>
);

export const renderWithQuery = (
  ui: ReactElement,
  options?: Omit<RenderOptions, "wrapper">
) => render(ui, { wrapper: QueryWrapper, ...options });

/** `fireEvent.submit` target: skips the browser's native `required` checks so schema errors can be tested. */
export const getForm = (container: HTMLElement) => {
  const form = container.querySelector("form");
  if (!form) {
    throw new Error("No <form> rendered");
  }
  return form;
};

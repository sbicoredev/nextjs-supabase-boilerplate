"use client";

import { ThemeProvider } from "@wrksz/themes";

/**
 * Light/dark/system for the public site and the auth pages. Client-only and
 * non-blocking, so those routes stay eligible for static rendering. (The
 * dashboard keeps its own, cookie-based theme: see features/theme.)
 */
export function SiteThemeProvider({ children }: React.PropsWithChildren) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      disableTransitionOnChange
      enableSystem
    >
      {children}
    </ThemeProvider>
  );
}

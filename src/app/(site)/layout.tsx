import { RootDocument } from "~/components/root-document";
import { SiteThemeProvider } from "~/components/site-theme-provider";

/**
 * No `cookies()`/`headers()`/session read here: see `src/app/layout.tsx` for
 * why that matters. Dark/light mode is client-side (`SiteThemeProvider`).
 */
export default function SiteGroupLayout({ children }: React.PropsWithChildren) {
  return (
    <RootDocument>
      <SiteThemeProvider>{children}</SiteThemeProvider>
    </RootDocument>
  );
}

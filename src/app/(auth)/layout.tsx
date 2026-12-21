import { RootDocument } from "~/components/root-document";
import { SiteThemeProvider } from "~/components/site-theme-provider";

export default function AuthLayout({ children }: React.PropsWithChildren) {
  return (
    <RootDocument>
      <SiteThemeProvider>
        <div className="flex min-h-screen flex-col">
          <main className="grid grow">{children}</main>
        </div>
      </SiteThemeProvider>
    </RootDocument>
  );
}

import { RootDocument } from "~/components/root-document";
import { ThemeCustomizerContext } from "~/contexts/theme-context";
import { getThemePreference } from "~/features/theme/utils";
import { fontRegistry } from "~/lib/fonts";

const SYSTEM_THEME_SCRIPT =
  "if(matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark'}";

export default async function DashboardGroupLayout({
  children,
}: React.PropsWithChildren) {
  const preference = await getThemePreference();
  const allowedFonts = Object.entries(fontRegistry).map(([key, f]) => ({
    value: key as keyof typeof fontRegistry,
    label: f.label,
  }));

  return (
    <RootDocument
      className={preference.themeMode === "dark" ? "dark" : ""}
      dir={preference.pageDirection}
      fontHeading={fontRegistry[preference.fontHeading].cssVar}
      fontSans={fontRegistry[preference.fontPrimary].cssVar}
      head={
        preference.themeMode === "system" ? (
          // Applies the OS preference before first paint; the server can't
          // know it. Static string, no user input.
          <script
            // biome-ignore lint/security/noDangerouslySetInnerHtml: static, input-free script that avoids a theme flash.
            dangerouslySetInnerHTML={{ __html: SYSTEM_THEME_SCRIPT }}
          />
        ) : null
      }
      themePreset={preference.themePreset}
    >
      <ThemeCustomizerContext
        allowedFonts={allowedFonts}
        themeStoreState={preference}
      >
        {children}
      </ThemeCustomizerContext>
    </RootDocument>
  );
}

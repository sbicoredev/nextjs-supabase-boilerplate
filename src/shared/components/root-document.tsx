import type * as React from "react";

type Props = React.PropsWithChildren<{
  lang?: string;
  dir?: "ltr" | "rtl";
  /** e.g. "dark", applied before first paint (server-rendered preference). */
  className?: string;
  themePreset?: string;
  /** CSS variables of the fonts to use, e.g. "--font-geist" (see styles/fonts.css). */
  fontSans?: string;
  fontHeading?: string;
  /** Extra `<head>` content, e.g. a pre-paint theme script. */
  head?: React.ReactNode;
}>;

/**
 * The `<html>`/`<body>` shell. The app has three root layouts (site, auth,
 * dashboard, see `app/layout.tsx` for why), and each one renders this, so the
 * document is defined once. `suppressHydrationWarning` is required because
 * the theme libraries set the `dark` class before React hydrates.
 */
export function RootDocument({
  children,
  lang = "en",
  dir,
  className,
  themePreset,
  fontSans = "--font-geist",
  fontHeading = "--font-montserrat",
  head,
}: Props) {
  const style = {
    "--font-sans": `var(${fontSans})`,
    "--font-heading": `var(${fontHeading})`,
  } as React.CSSProperties;

  return (
    <html
      className={className}
      data-theme-preset={themePreset}
      dir={dir}
      lang={lang}
      style={style}
      suppressHydrationWarning
    >
      {/* biome-ignore lint/style/noHeadElement: this is the App Router root layout, where <head> is the document head (next/head is Pages Router only). */}
      {head ? <head>{head}</head> : null}
      <body>{children}</body>
    </html>
  );
}

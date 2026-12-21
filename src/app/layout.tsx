import type { Metadata } from "next";

import { Providers } from "~/components/providers";
import { constructMetadata } from "~/lib/construct-metadata";

import "../styles/globals.css";

export const metadata: Metadata = constructMetadata({});

/**
 * Why there are three `<html>` documents (one each in `(site)`, `(auth)` and
 * `(dashboard)`, all rendering `RootDocument`) and this layout has none:
 *
 * Reading `cookies()`/`headers()` in a root layout opts the ENTIRE app out of
 * static rendering, because a route's static/dynamic status comes from its whole
 * layout tree. The dashboard must read its theme cookie to set attributes on
 * `<html>` (dark class, direction, preset, fonts), because dialogs and menus
 * portal to <body>, outside any wrapper element. Giving each group its own
 * root keeps the public site static and puts the cookie read only where it is
 * needed. The price: navigating between groups is a full page load.
 *
 * Collapsing to one root needs the dashboard theme applied without a server
 * read (pre-paint script + client effect), i.e. one theme mechanism instead of
 * two. That is the "one theme mechanism" work, and it should land with it.
 *
 * `<Providers>` only sets up client-side context (TanStack Query, tooltips,
 * toasts); it does not read any request data.
 */
export default function RootLayout({ children }: React.PropsWithChildren) {
  return <Providers>{children}</Providers>;
}

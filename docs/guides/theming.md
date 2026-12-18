# Theming

You can configure colors, fonts, layout and sidebar behavior. Visitors on public
pages get light, dark or system mode, and signed-in users also get the full theme
customizer in the dashboard.

## How it is wired

| Area                  | Mechanism                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| Tokens                | CSS custom properties in `src/styles/globals.css` (`:root` and `.dark`)                                   |
| Presets               | `src/styles/presets/theme-*.css`, selected with `data-theme-preset` on `<html>`                           |
| Fonts                 | self-hosted through Fontsource, registered in `src/styles/fonts.css`, listed in `src/shared/lib/fonts.ts` |
| Dashboard preferences | Zustand store persisted in the `dashboard-theme` cookie                                                   |
| Server-side render    | `getThemePreference()` reads the cookie so the first paint is correct                                     |
| Public pages          | `@wrksz/themes` `ThemeProvider` (class `dark` on `<html>`, system aware)                                  |

```mermaid
flowchart LR
  C["theme customizer"] --> Z["Zustand store"] --> K["dashboard-theme cookie<br/>24 hours, SameSite=Strict"]
  K --> S["getThemePreference() on the server"] --> H["Correct theme on first paint"]
```

The defaults are in `DEFAULT_THEME_PREFERENCE` (`src/shared/constants/theme.ts`):

| Preference           | Default      | Options                                                                                               |
| -------------------- | ------------ | ----------------------------------------------------------------------------------------------------- |
| `themeMode`          | `system`     | `system`, `dark`, `light`                                                                             |
| `themePreset`        | `default`    | `default`, `caffeine`, `catppuccin`, `elegant-luxury`, `modern-minimal`, `ocean-breeze`, `solar-dusk` |
| `fontPrimary`        | `geist`      | any key of `fontRegistry`                                                                             |
| `fontHeading`        | `montserrat` | any key of `fontRegistry`                                                                             |
| `pageDirection`      | `ltr`        | `ltr`, `rtl`                                                                                          |
| `pageLayout`         | `full-width` | `full-width`, `centered`                                                                              |
| `sidebarSide`        | `left`       | `left`, `right`                                                                                       |
| `sidebarVariant`     | `sidebar`    | `sidebar`, `floating`, `inset`                                                                        |
| `sidebarCollapsible` | `icon`       | `offcanvas`, `icon`, `none`                                                                           |

The cookie lasts 24 hours and is `SameSite=Strict`. The customizer panel opens from
the dashboard header.

## Change the default look

Edit the `:root` and `.dark` blocks in `src/styles/globals.css`. Colors use
`oklch()`. The tokens follow shadcn/ui naming (`--background`, `--foreground`,
`--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`,
`--ring`, `--chart-1` to `--chart-5`, `--sidebar-*`, `--radius` and the shadow
variables). Components read these tokens, so changing them restyles the whole app.

To change which preset new visitors start with, set `themePreset` in
`DEFAULT_THEME_PREFERENCE`.

## Add a preset

1. Create `src/styles/presets/theme-<name>.css` with a light and a dark block,
   following the existing files:

   ```css
   :root[data-theme-preset="my-brand"] {
     --background: oklch(0.99 0 0);
     --primary: oklch(0.55 0.2 260);
     /* ...every token the default theme defines... */
   }

   .dark[data-theme-preset="my-brand"] {
     --background: oklch(0.2 0 0);
     --primary: oklch(0.7 0.15 260);
   }
   ```

2. Import it in `src/styles/globals.css` with the other presets.
3. Add `"my-brand"` to `THEME_PRESETS` in `src/shared/constants/theme.ts`.
4. That's all it needs to show up. The customizer in
   `src/features/theme/components/theme-customizer.tsx` builds its preset list from
   `THEME_PRESETS`.

## Add a font

Fonts are self-hosted so builds never need access to Google Fonts, which helps with
air-gapped Docker builds.

1. Run `pnpm add @fontsource-variable/<font>` (or `@fontsource/<font>` for static
   weights).
2. Import it in `src/styles/fonts.css` and define a `--font-<name>` custom property
   in the `:root` block there.
3. Add an entry to `fontRegistry` in `src/shared/lib/fonts.ts`
   (`{ label, cssVar }`). It then appears in the customizer.

Public and auth pages use `--font-geist` for body text and `--font-montserrat` for
headings, set in their group layouts.

## Dark mode transitions

`src/styles/dark-mode-transition.css` and the `use-circular-transition` hook
provide the animated switch between light and dark. To turn it off, remove the hook
call in the toggle components.

## Right-to-left

Choose RTL in the customizer or set `pageDirection: "rtl"`. Components are
generated with RTL support (`"rtl": true` in `components.json`), and the layout uses
logical utilities such as `ms-*` and `me-*`. Prefer those over `ml-*` and `mr-*` in
new code.

## Branding checklist

- `NEXT_PUBLIC_APP_NAME` and `NEXT_PUBLIC_APP_URL` (build time)
- `src/configs/site-config.ts`: description, author, social links, repository
- `public/`: `logo.svg`, `icon.svg`, `favicon.ico`, `apple-icon.png`,
  `icon-192.png`, `icon-512.png`, `opengraph-image.png`
- `src/shared/components/logo.tsx`

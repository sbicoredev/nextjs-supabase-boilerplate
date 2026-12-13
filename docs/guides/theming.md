# Theming

Colours, fonts, layout and sidebar behaviour are all configurable. Visitors on
public pages get light, dark or system mode; signed-in users also get the full
theme customizer in the dashboard.

## How it is wired

| Area                  | Mechanism                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| Tokens                | CSS custom properties in `src/styles/globals.css` (`:root` and `.dark`)                                   |
| Presets               | `src/styles/presets/theme-*.css`, selected with `data-theme-preset` on `<html>`                           |
| Fonts                 | self-hosted through Fontsource, registered in `src/styles/fonts.css`, listed in `src/shared/lib/fonts.ts` |
| Dashboard preferences | Zustand store persisted in the `dashboard-theme` cookie                                                   |
| Server-side render    | `getThemePreference()` reads the cookie so the first paint is correct                                     |
| Public pages          | `@wrksz/themes` `ThemeProvider` (class `dark` on `<html>`, system aware)                                  |

Defaults are in `DEFAULT_THEME_PREFERENCE` (`src/shared/constants/theme.ts`):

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

The cookie lasts 24 hours, `SameSite=Strict`. The customizer panel opens from the
dashboard header.

## Change the default look

Edit the `:root` and `.dark` blocks in `src/styles/globals.css`. Colours use
`oklch()`. The tokens follow shadcn/ui naming (`--background`, `--foreground`,
`--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`,
`--ring`, `--chart-1` to `--chart-5`, `--sidebar-*`, `--radius`, shadow
variables). Components read the tokens, so changing them restyles the app.

To change which preset is selected for new visitors, set `themePreset` in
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
4. Nothing else is needed for it to appear: the customizer in
   `src/features/theme/components/theme-customizer.tsx` builds its preset list from
   `THEME_PRESETS`.

## Add a font

Fonts are self-hosted so builds never need access to Google Fonts (useful for
air-gapped Docker builds).

1. `pnpm add @fontsource-variable/<font>` (or `@fontsource/<font>` for static
   weights).
2. Import it in `src/styles/fonts.css` and define a `--font-<name>` custom
   property in the `:root` block there.
3. Add an entry to `fontRegistry` in `src/shared/lib/fonts.ts`
   (`{ label, cssVar }`). It then appears in the customizer.

Public and auth pages use `--font-geist` for body and `--font-montserrat` for
headings, set in their group layouts.

## Dark mode transitions

`src/styles/dark-mode-transition.css` and the `use-circular-transition` hook
provide the animated switch between light and dark. Remove the hook call in the
toggle components to disable it.

## Right-to-left

Choose RTL in the customizer or set `pageDirection: "rtl"`. Components are
generated with RTL support (`"rtl": true` in `components.json`), and layout uses
logical utilities such as `ms-*` and `me-*`. Prefer those over `ml-*`/`mr-*` in
new code.

## Branding checklist

- `NEXT_PUBLIC_APP_NAME` and `NEXT_PUBLIC_APP_URL` (build time)
- `src/configs/site-config.ts`: description, author, social links, repository
- `public/`: `logo.svg`, `icon.svg`, `favicon.ico`, `apple-icon.png`,
  `icon-192.png`, `icon-512.png`, `opengraph-image.png`
- `src/shared/components/logo.tsx`

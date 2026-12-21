import { z } from "zod";

import {
  DEFAULT_THEME_PREFERENCE as D,
  PAGE_DIRECTION,
  PAGE_LAYOUT,
  SIDEBAR_COLLAPSIBLE,
  SIDEBAR_SIDE,
  SIDEBAR_VARIANT,
  THEME_MODE,
  THEME_PRESETS,
} from "~/constants/theme";
import type { FontKey, ThemePreference } from "~/contexts/theme-context";
import { fontRegistry } from "~/lib/fonts";

const fontKeys = Object.keys(fontRegistry) as [FontKey, ...FontKey[]];

/** Every field falls back on its own, so one bad value never breaks the rest. */
const preferenceSchema = z.object({
  isCustomizerOpen: z.boolean().catch(D.isCustomizerOpen),
  themeMode: z.enum(THEME_MODE).catch(D.themeMode),
  themePreset: z.enum(THEME_PRESETS).catch(D.themePreset),
  fontPrimary: z.enum(fontKeys).catch(D.fontPrimary),
  fontHeading: z.enum(fontKeys).catch(D.fontHeading),
  pageDirection: z.enum(PAGE_DIRECTION).catch(D.pageDirection),
  pageLayout: z.enum(PAGE_LAYOUT).catch(D.pageLayout),
  sidebarSide: z.enum(SIDEBAR_SIDE).catch(D.sidebarSide),
  sidebarVariant: z.enum(SIDEBAR_VARIANT).catch(D.sidebarVariant),
  sidebarCollapsible: z.enum(SIDEBAR_COLLAPSIBLE).catch(D.sidebarCollapsible),
});

/**
 * Turns the raw theme cookie into a safe preference. The cookie is written by
 * the browser, so it is untrusted: malformed JSON, wrong shapes and unknown
 * values all fall back to the defaults instead of crashing the dashboard.
 */
export function parseThemePreference(raw: string | undefined): ThemePreference {
  if (!raw) {
    return D;
  }
  let state: unknown;
  try {
    state = (JSON.parse(raw) as { state?: unknown } | null)?.state;
  } catch {
    return D;
  }
  if (typeof state !== "object" || state === null) {
    return D;
  }
  return preferenceSchema.parse(state);
}

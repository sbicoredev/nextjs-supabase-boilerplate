import { describe, expect, it } from "vitest";

import { DEFAULT_THEME_PREFERENCE } from "~/constants/theme";

import { parseThemePreference } from "./preference";

const cookie = (state: unknown) => JSON.stringify({ state, version: 0 });

describe("parseThemePreference", () => {
  it("returns the defaults without a cookie", () => {
    expect(parseThemePreference(undefined)).toEqual(DEFAULT_THEME_PREFERENCE);
  });

  it("survives malformed JSON and wrong shapes", () => {
    for (const raw of ["{not json", "null", "[]", '"x"', cookie(null), "{}"]) {
      expect(parseThemePreference(raw), raw).toEqual(DEFAULT_THEME_PREFERENCE);
    }
  });

  it("keeps valid values and replaces only the invalid ones", () => {
    const result = parseThemePreference(
      cookie({ themeMode: "light", fontPrimary: "comicSans", sidebarSide: 7 })
    );
    expect(result.themeMode).toBe("light");
    expect(result.fontPrimary).toBe(DEFAULT_THEME_PREFERENCE.fontPrimary);
    expect(result.sidebarSide).toBe(DEFAULT_THEME_PREFERENCE.sidebarSide);
  });
});

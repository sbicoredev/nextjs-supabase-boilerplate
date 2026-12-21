import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";

import { DASHBOARD_THEME_COOKIE_NAME } from "~/constants/theme";

import { parseThemePreference } from "./preference";

export const getThemePreference = cache(async () =>
  parseThemePreference(
    (await cookies()).get(DASHBOARD_THEME_COOKIE_NAME)?.value
  )
);

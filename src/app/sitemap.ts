import type { MetadataRoute } from "next";

import { siteConfig } from "~/configs/site-config";
import { AUTH_ROUTES } from "~/constants/auth";

// Public, indexable pages only. Paths come from AUTH_ROUTES so the sitemap
// can't drift from the real routes again.
const PUBLIC_PATHS = [
  { path: "", changeFrequency: "weekly", priority: 1 },
  { path: AUTH_ROUTES.signIn, changeFrequency: "monthly", priority: 0.5 },
  { path: AUTH_ROUTES.signUp, changeFrequency: "monthly", priority: 0.5 },
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PATHS.map(({ path, changeFrequency, priority }) => ({
    url: `${siteConfig.url}${path}`,
    lastModified: new Date(),
    changeFrequency,
    priority,
  }));
}

import type { MetadataRoute } from "next";

import { siteConfig } from "~/configs/site-config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Authenticated area and API: nothing here belongs in a search index.
        disallow: ["/dashboard", "/api/"],
      },
    ],
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}

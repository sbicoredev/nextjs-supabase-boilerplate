import "server-only";

import type { Metadata } from "next";

import { siteConfig } from "~/configs/site-config";

type Props = {
  title?: string;
  description?: string;
  /** Absolute URL or site path of the share image. Default: the site's OG image. */
  image?: string;
  video?: string;
  canonicalUrl?: string;
} & Metadata;

export function constructMetadata({
  title = siteConfig.name,
  description = siteConfig.description,
  image = "/opengraph-image.png",
  video,
  canonicalUrl,
  openGraph,
  twitter,
  ...rest
}: Props): Metadata {
  const imageUrl = new URL(image, siteConfig.url).toString();
  const shareImage = {
    url: imageUrl,
    width: 1200,
    height: 630,
    alt: siteConfig.name,
  };
  return {
    title: { default: title, template: `%s - ${title}` },
    description,
    keywords: ["Next.js", "React", "Shadcn"],
    authors: {
      name: siteConfig.owner.name,
      ...(siteConfig.owner.url && { url: siteConfig.owner.url }),
    },
    creator: siteConfig.owner.name,
    icons: {
      icon: [
        { url: "/favicon.ico", type: "image/x-icon", sizes: "32x32" },
        { url: "/icon.svg", type: "image/svg+xml", sizes: "any" },
      ],
      apple: { url: "/apple-icon.png", type: "image/png", sizes: "180x180" },
    },
    metadataBase: new URL(siteConfig.url),
    alternates: { canonical: canonicalUrl },
    ...rest,
    // Merged last so a caller's `openGraph` / `twitter` adds to the defaults
    // instead of replacing them wholesale.
    openGraph: {
      type: "website",
      title,
      description,
      siteName: siteConfig.name,
      url: siteConfig.url,
      images: [shareImage],
      ...(video && { videos: video }),
      ...openGraph,
    },
    twitter: {
      title,
      description,
      ...(siteConfig.xHandle && {
        site: `@${siteConfig.xHandle}`,
        creator: `@${siteConfig.xHandle}`,
      }),
      card: "summary_large_image",
      images: [shareImage],
      ...(video && { player: video }),
      ...twitter,
    },
  };
}

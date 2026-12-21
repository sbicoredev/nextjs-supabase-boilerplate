import type { NextConfig } from "next";

import "./src/shared/env/server";
import "./src/shared/env/client";

const isDev = process.env.NODE_ENV === "development";

/**
 * Content-Security-Policy without nonces, per
 * https://nextjs.org/docs/app/guides/content-security-policy ("Without
 * Nonces"). A nonce-based policy would force every page to render
 * dynamically and turn off static optimization, which this template
 * deliberately keeps for its public pages.
 *
 * Tighten per project: drop 'unsafe-inline' for scripts by moving to nonces
 * (see the guide) or the experimental SRI mode, and list any third-party
 * origins (analytics, fonts) in the relevant directive.
 * `img-src` lists only the hosts of the OAuth providers' profile pictures
 * (Google, GitHub); uploaded avatars are same-origin (/api/avatars). Add a host
 * here when you enable another provider. A wildcard `https:` would let any
 * user-supplied picture URL load from, and so reveal the viewer to, any server.
 * There is deliberately no Supabase origin: the browser never calls it.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://*.googleusercontent.com https://avatars.githubusercontent.com",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  experimental: {
    agentUpgrade: false,
    // Lets src/app/global-not-found.tsx render the 404 for unmatched URLs with
    // its own <html>/<body> (the root layout has none; see that file).
    globalNotFound: true,
    // Avatar uploads go through a Server Action (2 MB limit + form overhead).
    serverActions: { bodySizeLimit: "3mb" },
  },
  output: "standalone",
  poweredByHeader: false,
  compress: true,
  reactStrictMode: true,
  images: { formats: ["image/avif", "image/webp"] },
  transpilePackages: ["@t3-oss/env-nextjs", "@t3-oss/env-core"],
  headers: async () => [
    {
      source: "/(.*)",
      headers: [
        { key: "Content-Security-Policy", value: contentSecurityPolicy },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        {
          key: "Permissions-Policy",
          value: "camera=(), microphone=(), geolocation=()",
        },
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains; preload",
        },
      ],
    },
    // Uploaded pictures may load and run nothing. This has to be set here: a
    // `headers()` entry replaces what a route handler sets, and for a repeated
    // key the later entry wins, so keep it after the catch-all above.
    {
      source: "/api/avatars/:path*",
      headers: [
        {
          key: "Content-Security-Policy",
          value: "default-src 'none'; sandbox",
        },
      ],
    },
  ],
};

export default config;

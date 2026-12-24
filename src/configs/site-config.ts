import { clientEnv } from "~/env/client";

const currentYear = new Date().getFullYear().toString();
const websiteLaunchYear = "2026";

type SiteConfig = {
  name: string;
  url: string;
  locale: string;
  language: string;
  description: string;
  copywriteYears: string;
  /** Who the footer and metadata credit. Defaults to the app name. */
  owner: { name: string; url?: string };
  /** Social and contact links. A link left out is simply not rendered. */
  links: { github?: string; x?: string; linkedin?: string; email?: string };
  /** `twitter:site` and `twitter:creator`, without the "@". Omitted when empty. */
  xHandle?: string;
  /** Source repository. Adds the "Star on GitHub" and "Explore Documentation" buttons. */
  repoUrl?: string;
  /** Your Terms and Privacy pages. The sign-in notice only appears when one is set. */
  legal: { termsUrl?: string; privacyUrl?: string };
  /** Links in the public footer. Empty by default, so nothing points nowhere. */
  footerLinks: { title: string; href: string }[];
};

/**
 * The only place that holds who "you" are. Replace these details if you fork
 * the project. (The app name, URL and Supabase settings come from environment
 * variables.)
 */
const name = clientEnv.NEXT_PUBLIC_APP_NAME ?? "Startline";

export const siteConfig: SiteConfig = {
  name,
  url: clientEnv.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  locale: "en-US",
  language: "en-us",
  description: "A production-ready Next.js and Supabase starter",
  copywriteYears:
    currentYear === websiteLaunchYear
      ? currentYear
      : `${websiteLaunchYear}-${currentYear}`,
  owner: { name: "Sajid", url: "https://github.com/sbicoredev" },
  links: {
    github: "https://github.com/sbicoredev",
    x: "https://x.com/sbicoredev",
    linkedin: "https://linkedin.com/in/sbicoredev",
    email: "sbicoredev@gmail.com",
  },
  xHandle: "sbicoredev",
  repoUrl: "https://github.com/sbicoredev/nextjs-supabase-boilerplate",
  legal: {},
  footerLinks: [],
};

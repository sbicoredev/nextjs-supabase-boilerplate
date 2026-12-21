import Image from "next/image";
import Link from "next/link";

import { Container } from "~/components/container";
import { Logo } from "~/components/logo";
import { siteConfig } from "~/configs/site-config";

const { links, footerLinks, owner } = siteConfig;

const external = { rel: "noopener noreferrer", target: "_blank" } as const;
const iconLink = "block text-muted-foreground hover:text-primary";

export const SiteFooter = () => (
  <footer className="mt-auto py-8 md:py-10">
    <Container>
      <Link aria-label="go home" className="mx-auto block size-fit" href="/">
        <Logo />
      </Link>

      {footerLinks.length > 0 ? (
        <div className="my-8 flex flex-wrap justify-center gap-6 text-sm">
          {footerLinks.map((link) => (
            <Link
              className="block text-muted-foreground duration-150 hover:text-primary"
              href={link.href}
              key={link.title}
            >
              <span>{link.title}</span>
            </Link>
          ))}
        </div>
      ) : null}

      {links.github || links.x || links.email || links.linkedin ? (
        <div className="my-8 flex flex-wrap justify-center gap-6 text-sm">
          {links.github ? (
            <Link
              aria-label="Github"
              className={iconLink}
              href={links.github}
              {...external}
            >
              <Image
                alt="github logo"
                className="size-6 dark:invert"
                height={40}
                src="/assets/github-icon.svg"
                width={40}
              />
            </Link>
          ) : null}
          {links.x ? (
            <Link
              aria-label="X/Twitter"
              className={iconLink}
              href={links.x}
              {...external}
            >
              <svg
                aria-label="X Icon"
                className="size-6"
                height="1em"
                viewBox="0 0 24 24"
                width="1em"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M10.488 14.651L15.25 21h7l-7.858-10.478L20.93 3h-2.65l-5.117 5.886L8.75 3h-7l7.51 10.015L2.32 21h2.65zM16.25 19L5.75 5h2l10.5 14z"
                  fill="currentColor"
                />
              </svg>
            </Link>
          ) : null}
          {links.email ? (
            <Link
              aria-label="Email"
              className={iconLink}
              href={`mailto:${links.email}`}
              {...external}
            >
              <Image
                alt="email logo"
                className="size-6"
                height={40}
                src="/assets/gmail-icon.svg"
                width={40}
              />
            </Link>
          ) : null}
          {links.linkedin ? (
            <Link
              aria-label="LinkedIn"
              className={iconLink}
              href={links.linkedin}
              {...external}
            >
              <Image
                alt="linkedin logo"
                className="size-6"
                height={40}
                src="/assets/linkedin-icon.svg"
                width={40}
              />
            </Link>
          ) : null}
        </div>
      ) : null}

      <p className="mt-8 text-center text-sm text-muted-foreground">
        Copyright © {siteConfig.copywriteYears}{" "}
        {owner.url ? <Link href={owner.url}>{owner.name}</Link> : owner.name} •
        All rights reserved
      </p>
    </Container>
  </footer>
);

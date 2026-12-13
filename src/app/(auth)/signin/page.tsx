import type { Metadata } from "next";
import { connection } from "next/server";

import { authConfig } from "~/configs/auth-config";
import { SignInForm } from "~/features/auth";
import { redirectIfSignedIn } from "~/server/auth/guards";

export const metadata: Metadata = {
  title: "Sign in",
};

export default async function SignInPage() {
  // Read at request time, not build time: which OAuth providers exist depends
  // on runtime env, and the image is built once and promoted across
  // environments (see Dockerfile).
  await connection();
  await redirectIfSignedIn();
  return (
    <SignInForm
      className="max-w-xl place-content-center justify-self-center md:max-w-5xl"
      oauthProviders={authConfig.enabledOAuthProviders}
    />
  );
}

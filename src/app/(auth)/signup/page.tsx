import type { Metadata } from "next";
import { connection } from "next/server";

import { authConfig } from "~/configs/auth-config";
import { SignUpForm } from "~/features/auth";
import { redirectIfSignedIn } from "~/server/auth/guards";

export const metadata: Metadata = {
  title: "Sign Up",
};

export default async function SignUpPage() {
  // Read at request time, not build time: which OAuth providers exist depends
  // on runtime env, and the image is built once and promoted across
  // environments (see Dockerfile).
  await connection();
  await redirectIfSignedIn();
  return (
    <SignUpForm
      className="max-w-xl place-content-center justify-self-center md:max-w-5xl"
      oauthProviders={authConfig.enabledOAuthProviders}
    />
  );
}

"use client";

import Link from "next/link";

import { Button } from "~/components/ui/button";
import { AUTH_ROUTES } from "~/constants/auth";
import { useSessionUser } from "~/features/auth";

/**
 * The landing page's main button. Who is signed in is only known in the
 * browser (same query as the header, so one request), which lets the page
 * itself be static and cacheable instead of rendering per visitor.
 */
export function GetStartedButton() {
  const { data: user } = useSessionUser();
  return (
    <Button
      className="hidden sm:flex"
      nativeButton={false}
      render={<Link href={user ? "/dashboard" : AUTH_ROUTES.signIn} />}
      size="sm"
    >
      {user ? "Go To Dashboard" : "Get Started"}
    </Button>
  );
}

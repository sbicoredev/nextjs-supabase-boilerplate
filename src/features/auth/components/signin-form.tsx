"use client";

import { cn } from "cn";
import Link from "next/link";
import type * as React from "react";

import { useAppForm } from "~/components/form/use-app-form";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
import {
  FieldDescription,
  FieldGroup,
  FieldSeparator,
} from "~/components/ui/field";
import type { OAuthProvider } from "~/constants/auth";
import { AUTH_ROUTES } from "~/constants/auth";
import { applyActionResult, submitForm } from "~/utils/form";

import { useSignIn } from "../hooks/use-signin";
import { signInSchema } from "../schemas";
import { AuthSideImage } from "./auth-side-image";
import { LegalNotice } from "./legal-notice";
import { SocialSignIn } from "./social-sign-in";

export const SignInForm = ({
  className,
  oauthProviders = [],
  ...props
}: React.ComponentProps<"div"> & {
  /** Providers configured on the server; empty hides the social buttons. */
  oauthProviders?: readonly OAuthProvider[];
}) => {
  const { mutateAsync } = useSignIn();

  const form = useAppForm({
    defaultValues: { email: "", password: "" },
    validators: { onSubmit: signInSchema },
    onSubmit: async ({ value, formApi }) => {
      applyActionResult(await mutateAsync(value), formApi);
    },
  });

  return (
    <div className={cn("w-full space-y-6 p-4", className)} {...props}>
      <Card className="overflow-hidden p-0">
        <CardContent className="grid p-0 md:grid-cols-2">
          <form className="p-6 md:p-8" onSubmit={submitForm(form)}>
            <FieldGroup>
              <div className="flex flex-col items-center gap-2 text-center">
                <h2 className="text-2xl">Welcome back</h2>
                <p className="text-balance text-muted-foreground">
                  Login to your account
                </p>
              </div>

              <form.AppForm>
                <form.FormError />
              </form.AppForm>

              <form.AppField name="email">
                {(field) => (
                  <field.TextField
                    autoComplete="email"
                    label="Email"
                    placeholder="Enter your email"
                    type="email"
                  />
                )}
              </form.AppField>

              <form.AppField name="password">
                {(field) => (
                  <field.TextField
                    autoComplete="current-password"
                    label="Password"
                    labelAction={
                      <Button
                        className="ms-auto h-4 p-0"
                        nativeButton={false}
                        render={<Link href={AUTH_ROUTES.forgotPassword} />}
                        type="button"
                        variant="link"
                      >
                        Forgot your password?
                      </Button>
                    }
                    placeholder="Enter your password"
                    type="password"
                  />
                )}
              </form.AppField>

              <form.AppForm>
                <form.SubmitButton submittingLabel="Signing in…">
                  Sign in
                </form.SubmitButton>
              </form.AppForm>

              {oauthProviders.length > 0 ? (
                <>
                  <FieldSeparator className="*:data-[slot=field-separator-content]:bg-card">
                    Or continue with
                  </FieldSeparator>
                  <SocialSignIn providers={oauthProviders} verb="Continue" />
                </>
              ) : null}

              <FieldDescription className="text-center">
                Don&apos;t have an account?{" "}
                <Link href={AUTH_ROUTES.signUp}>Sign up</Link>
              </FieldDescription>
            </FieldGroup>
          </form>
          <AuthSideImage />
        </CardContent>
      </Card>
      <LegalNotice />
    </div>
  );
};

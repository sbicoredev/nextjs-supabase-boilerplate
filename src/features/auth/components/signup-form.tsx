"use client";

import { cn } from "cn";
import Link from "next/link";
import type * as React from "react";

import { useAppForm } from "~/components/form/use-app-form";
import { Card, CardContent } from "~/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldSeparator,
} from "~/components/ui/field";
import type { OAuthProvider } from "~/constants/auth";
import { AUTH_ROUTES } from "~/constants/auth";
import { PASSWORD_LENGTH } from "~/constants/limits";
import { applyActionResult, submitForm } from "~/utils/form";

import { useSignUp } from "../hooks/use-signup";
import { signUpSchema } from "../schemas";
import { AuthSideImage } from "./auth-side-image";
import { LegalNotice } from "./legal-notice";
import { SocialSignIn } from "./social-sign-in";

export const SignUpForm = ({
  className,
  oauthProviders = [],
  ...props
}: React.ComponentProps<"div"> & {
  /** Providers configured on the server; empty hides the social buttons. */
  oauthProviders?: readonly OAuthProvider[];
}) => {
  const { mutateAsync } = useSignUp();

  const form = useAppForm({
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
    validators: { onSubmit: signUpSchema },
    onSubmit: async ({ value, formApi }) => {
      applyActionResult(await mutateAsync(value), formApi);
    },
  });

  return (
    <div className={cn("w-full space-y-6 p-4", className)} {...props}>
      <Card className="max-w-full min-w-full overflow-hidden p-0 md:min-w-full">
        <CardContent className="grid p-0 md:grid-cols-2">
          <form className="p-6 md:p-8" onSubmit={submitForm(form)}>
            <FieldGroup>
              <div className="flex flex-col items-center gap-2 text-center">
                <h2 className="text-2xl">Create your account</h2>
                <p className="text-sm text-balance text-muted-foreground">
                  Enter your email below to create your account
                </p>
              </div>

              <form.AppForm>
                <form.FormError />
              </form.AppForm>

              <form.AppField name="name">
                {(field) => (
                  <field.TextField
                    autoComplete="name"
                    label="Name"
                    placeholder="Enter your full name"
                  />
                )}
              </form.AppField>

              <form.AppField name="email">
                {(field) => (
                  <field.TextField
                    autoComplete="email"
                    description="We'll use this to contact you. We will not share your email with anyone else."
                    label="Email"
                    placeholder="Enter your email"
                    type="email"
                  />
                )}
              </form.AppField>

              <Field>
                <Field className="grid grid-cols-2 gap-4">
                  <form.AppField name="password">
                    {(field) => (
                      <field.TextField
                        autoComplete="new-password"
                        label="Password"
                        placeholder="Enter your password"
                        type="password"
                      />
                    )}
                  </form.AppField>
                  <form.AppField name="confirmPassword">
                    {(field) => (
                      <field.TextField
                        autoComplete="new-password"
                        label="Confirm Password"
                        placeholder="Enter your password"
                        type="password"
                      />
                    )}
                  </form.AppField>
                </Field>
                <FieldDescription>
                  Must be at least {PASSWORD_LENGTH.min} characters long.
                </FieldDescription>
              </Field>

              <form.AppForm>
                <form.SubmitButton submittingLabel="Signing up…">
                  Sign up
                </form.SubmitButton>
              </form.AppForm>
              {oauthProviders.length > 0 ? (
                <>
                  <FieldSeparator className="*:data-[slot=field-separator-content]:bg-card">
                    Or continue with
                  </FieldSeparator>
                  <SocialSignIn providers={oauthProviders} verb="Sign up" />
                </>
              ) : null}

              <FieldDescription className="text-center">
                Already have an account?{" "}
                <Link href={AUTH_ROUTES.signIn}>Sign in</Link>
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

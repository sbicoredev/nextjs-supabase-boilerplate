// biome-ignore-all lint/a11y/noSvgWithoutTitle: explain
"use client";

import { useForm } from "@tanstack/react-form";
import { AlertTriangleIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type * as React from "react";

import { ButtonSpinner } from "~/components/button-spinner";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Card, CardContent } from "~/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import type { OAuthProvider } from "~/constants/auth";
import { AUTH_ROUTES } from "~/constants/auth";
import { ErrorMessage } from "~/constants/error-message";
import { cn } from "~/lib/utils";
import { mapToFormError } from "~/utils/form";

import { useSignUp } from "../hooks/use-signup";
import { signUpSchema } from "../schemas";
import { SocialSignIn } from "./social-sign-in";

export const SignUpForm = ({
  className,
  oauthProviders = [],
  ...props
}: React.ComponentProps<"div"> & {
  /** Providers configured on the server; empty hides the social buttons. */
  oauthProviders?: readonly OAuthProvider[];
}) => {
  const { mutateAsync, isSuccess } = useSignUp();

  const form = useForm({
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
    validators: { onSubmit: signUpSchema },
    onSubmit: async ({ value, formApi }) => {
      const { validationErrors, serverError } = await mutateAsync(value);
      if (validationErrors) {
        formApi.setErrorMap({
          onSubmit: {
            form: ErrorMessage.validation.failed,
            fields: mapToFormError(validationErrors.fieldErrors),
          },
        });
      } else if (serverError) {
        formApi.setErrorMap({ onSubmit: { form: serverError, fields: {} } });
      }
    },
  });

  return (
    <div className={cn("w-full space-y-6 p-4", className)} {...props}>
      <Card className="max-w-full min-w-full overflow-hidden p-0 md:min-w-full">
        <CardContent className="grid p-0 md:grid-cols-2">
          <form
            className="p-6 md:p-8"
            method="post"
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              form.handleSubmit();
            }}
          >
            <FieldGroup>
              <div className="flex flex-col items-center gap-2 text-center">
                <h2 className="text-2xl">Create your account</h2>
                <p className="text-sm text-balance text-muted-foreground">
                  Enter your email below to create your account
                </p>
              </div>

              <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
                {(errors) =>
                  errors && isSuccess ? (
                    <Alert className="border border-red-500/20 bg-red-500/10">
                      <AlertTriangleIcon />
                      <AlertTitle>Request Error</AlertTitle>
                      <AlertDescription>{errors.toString()}</AlertDescription>
                    </Alert>
                  ) : null
                }
              </form.Subscribe>

              <form.Field name="name">
                {(field) => {
                  const isInvalid =
                    field.state.meta.isTouched && !field.state.meta.isValid;
                  return (
                    <Field data-invalid={isInvalid}>
                      <FieldLabel htmlFor={field.name}>Name</FieldLabel>
                      <Input
                        aria-invalid={isInvalid}
                        id={field.name}
                        name={field.name}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder="Enter your full name"
                        required
                        value={field.state.value}
                      />
                      <FieldError errors={field.state.meta.errors} />
                    </Field>
                  );
                }}
              </form.Field>

              <form.Field name="email">
                {(field) => {
                  const isInvalid =
                    field.state.meta.isTouched && !field.state.meta.isValid;
                  return (
                    <Field data-invalid={isInvalid}>
                      <FieldLabel htmlFor={field.name}>Email</FieldLabel>
                      <Input
                        aria-invalid={isInvalid}
                        id={field.name}
                        name={field.name}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder="Enter your email"
                        required
                        type="email"
                        value={field.state.value}
                      />
                      <FieldError errors={field.state.meta.errors} />
                      <FieldDescription>
                        We&apos;ll use this to contact you. We will not share
                        your email with anyone else.
                      </FieldDescription>
                    </Field>
                  );
                }}
              </form.Field>

              <Field>
                <Field className="grid grid-cols-2 gap-4">
                  <form.Field name="password">
                    {(field) => {
                      const isInvalid =
                        field.state.meta.isTouched && !field.state.meta.isValid;
                      return (
                        <Field data-invalid={isInvalid}>
                          <FieldLabel htmlFor={field.name}>Password</FieldLabel>
                          <Input
                            aria-invalid={isInvalid}
                            id={field.name}
                            name={field.name}
                            onBlur={field.handleBlur}
                            onChange={(e) => field.handleChange(e.target.value)}
                            placeholder="Enter your password"
                            required
                            type="password"
                            value={field.state.value}
                          />
                          <FieldError errors={field.state.meta.errors} />
                        </Field>
                      );
                    }}
                  </form.Field>

                  <form.Field name="confirmPassword">
                    {(field) => {
                      const isInvalid =
                        field.state.meta.isTouched && !field.state.meta.isValid;
                      return (
                        <Field data-invalid={isInvalid}>
                          <FieldLabel htmlFor={field.name}>
                            Confirm Password
                          </FieldLabel>
                          <Input
                            aria-invalid={isInvalid}
                            id={field.name}
                            name={field.name}
                            onBlur={field.handleBlur}
                            onChange={(e) => field.handleChange(e.target.value)}
                            placeholder="Enter your password"
                            required
                            type="password"
                            value={field.state.value}
                          />
                          <FieldError errors={field.state.meta.errors} />
                        </Field>
                      );
                    }}
                  </form.Field>
                </Field>
                <FieldDescription>
                  Must be at least 8 characters long.
                </FieldDescription>
              </Field>

              <form.Subscribe
                selector={(state) => [state.canSubmit, state.isSubmitting]}
              >
                {([canSubmit, isSubmitting]) => (
                  <ButtonSpinner disabled={!canSubmit} spin={isSubmitting}>
                    {isSubmitting ? "Signing up…" : "Sign up"}
                  </ButtonSpinner>
                )}
              </form.Subscribe>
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
          <div className="relative hidden bg-muted md:block">
            <Image
              alt="Image"
              className="absolute inset-0 h-full w-full object-cover dark:brightness-[0.2] dark:grayscale"
              height={100}
              src="/assets/placeholder.svg"
              width={100}
            />
          </div>
        </CardContent>
      </Card>
      <FieldDescription className="px-6 text-center">
        By clicking continue, you agree to our{" "}
        <Link href="#">Terms of Service</Link> and{" "}
        <Link href="#">Privacy Policy</Link>.
      </FieldDescription>
    </div>
  );
};

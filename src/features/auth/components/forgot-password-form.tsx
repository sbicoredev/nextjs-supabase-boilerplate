"use client";

import { cn } from "cn";
import Link from "next/link";
import type * as React from "react";

import { useAppForm } from "~/components/form/use-app-form";
import { Card, CardContent } from "~/components/ui/card";
import { FieldDescription, FieldGroup } from "~/components/ui/field";
import { AUTH_ROUTES } from "~/constants/auth";
import { applyActionResult, submitForm } from "~/utils/form";

import { useForgotPassword } from "../hooks/use-forgot-password";
import { forgotPasswordSchema } from "../schemas";
import { AuthSideImage } from "./auth-side-image";

export const ForgotPasswordForm = ({
  className,
  ...props
}: React.ComponentProps<"div">) => {
  const { mutateAsync } = useForgotPassword();

  const form = useAppForm({
    defaultValues: { email: "" },
    validators: { onSubmit: forgotPasswordSchema },
    onSubmit: async ({ value, formApi }) => {
      applyActionResult(await mutateAsync(value), formApi);
    },
  });

  return (
    <div className={cn("w-full p-4", className)} {...props}>
      <Card className="overflow-hidden p-0">
        <CardContent className="grid min-h-130 p-0 md:grid-cols-2">
          <form
            className="content-center p-6 md:p-8"
            onSubmit={submitForm(form)}
          >
            <FieldGroup>
              <div className="flex flex-col items-center gap-2 text-center">
                <h2 className="text-2xl">Forgot your password?</h2>
                <p className="text-balance text-muted-foreground">
                  Reset using your email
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

              <form.AppForm>
                <form.SubmitButton submittingLabel="Sending…">
                  Send Request
                </form.SubmitButton>
              </form.AppForm>

              <FieldDescription className="text-center">
                Back to <Link href={AUTH_ROUTES.signIn}>Sign in</Link>
              </FieldDescription>
            </FieldGroup>
          </form>
          <AuthSideImage />
        </CardContent>
      </Card>
    </div>
  );
};

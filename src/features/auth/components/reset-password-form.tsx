"use client";

import { cn } from "cn";
import Link from "next/link";
import type * as React from "react";

import { useAppForm } from "~/components/form/use-app-form";
import { Card, CardContent } from "~/components/ui/card";
import { FieldDescription, FieldGroup } from "~/components/ui/field";
import { AUTH_ROUTES } from "~/constants/auth";
import { PASSWORD_LENGTH } from "~/constants/limits";
import { applyActionResult, submitForm } from "~/utils/form";

import { useResetPassword } from "../hooks/use-reset-password";
import { resetPasswordSchema } from "../schemas";
import { AuthSideImage } from "./auth-side-image";

type Props = React.ComponentProps<"div"> & {
  email: string;
};

export const ResetPasswordForm = ({ email, className, ...props }: Props) => {
  const { mutateAsync } = useResetPassword();

  const form = useAppForm({
    defaultValues: { email, otp: "", password: "", confirmPassword: "" },
    validators: { onSubmit: resetPasswordSchema },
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
                <h2 className="text-2xl">Enter new Password</h2>
                <p className="text-balance text-muted-foreground">
                  Update your password
                </p>
              </div>

              <form.AppForm>
                <form.FormError />
              </form.AppForm>

              <form.AppField name="otp">
                {(field) => <field.OtpField label="OTP" layout="spread" />}
              </form.AppField>

              <form.AppField name="password">
                {(field) => (
                  <field.TextField
                    autoComplete="new-password"
                    description={`Must be at least ${PASSWORD_LENGTH.min} characters long.`}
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

              <form.AppForm>
                <form.SubmitButton submittingLabel="Updating…">
                  Update Password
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

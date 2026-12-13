"use client";

import { useForm } from "@tanstack/react-form";
import { AlertTriangleIcon } from "lucide-react";
import Link from "next/link";

import { ButtonSpinner } from "~/components/button-spinner";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Field, FieldError, FieldGroup } from "~/components/ui/field";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "~/components/ui/input-otp";
import { AUTH_ROUTES } from "~/constants/auth";
import { ErrorMessage } from "~/constants/error-message";
import { cn } from "~/lib/utils";
import { mapToFormError } from "~/utils/form";

import { useSendVerificationOTP } from "../hooks/use-send-verification-otp";
import { useVerifyEmail } from "../hooks/use-verify-email";
import { verifyEmailSchema } from "../schemas";

type Props = React.ComponentProps<"div"> & {
  email: string;
};

export const VerifyEmailForm = ({ email, className, ...props }: Props) => {
  const { mutateAsync, isSuccess, isPending: isVerifying } = useVerifyEmail();
  const { mutate: resendOTP, isPending: isSendingOTP } =
    useSendVerificationOTP();

  const form = useForm({
    defaultValues: { otp: "" },
    validators: { onSubmit: verifyEmailSchema.omit({ email: true }) },
    onSubmit: async ({ value, formApi }) => {
      // On success the action redirects and resolves with nothing.
      const { validationErrors, serverError } =
        (await mutateAsync({ email, otp: value.otp })) ?? {};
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
    <div className={cn("space-y-6", className)} {...props}>
      <Card className="max-w-lg min-w-sm overflow-hidden">
        <CardHeader className="text-center">
          <CardTitle>Verify your email</CardTitle>
          <CardDescription>
            <p className="text-center">
              Enter the verification code sent to your email <br /> {email}
            </p>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            method="post"
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              form.handleSubmit();
            }}
          >
            <FieldGroup>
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

              <form.Field name="otp">
                {(field) => {
                  const isInvalid =
                    field.state.meta.isTouched && !field.state.meta.isValid;
                  return (
                    <Field data-invalid={isInvalid}>
                      <InputOTP maxLength={6} onChange={field.handleChange}>
                        <InputOTPGroup className="min-w-full place-content-center">
                          <InputOTPSlot index={0} />
                          <InputOTPSlot index={1} />
                          <InputOTPSlot index={2} />
                          <InputOTPSlot index={3} />
                          <InputOTPSlot index={4} />
                          <InputOTPSlot index={5} />
                        </InputOTPGroup>
                      </InputOTP>
                      <FieldError errors={field.state.meta.errors} />
                    </Field>
                  );
                }}
              </form.Field>

              <form.Subscribe
                selector={(state) => [state.canSubmit, state.isSubmitting]}
              >
                {([canSubmit, isSubmitting]) => (
                  <ButtonSpinner disabled={!canSubmit} spin={isSubmitting}>
                    {isSubmitting ? "Verifing…" : "Verify"}
                  </ButtonSpinner>
                )}
              </form.Subscribe>

              <Field>
                <ButtonSpinner
                  disabled={isSendingOTP || isVerifying}
                  onClick={() => resendOTP({ email })}
                  size={"sm"}
                  spin={isSendingOTP}
                  type="button"
                  variant={"link"}
                >
                  Didn't receive a code? Resend
                </ButtonSpinner>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
        <CardFooter className="justify-center">
          <Button
            className="font-normal"
            nativeButton={false}
            render={<Link href={AUTH_ROUTES.signUp} />}
            size="sm"
            variant="link"
          >
            Back to Sign Up
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
};

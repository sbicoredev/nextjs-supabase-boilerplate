"use client";

import { cn } from "cn";
import Link from "next/link";

import { ButtonSpinner } from "~/components/button-spinner";
import { useAppForm } from "~/components/form/use-app-form";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Field, FieldGroup } from "~/components/ui/field";
import { AUTH_ROUTES } from "~/constants/auth";
import { applyActionResult, submitForm } from "~/utils/form";

import { useSendVerificationOTP } from "../hooks/use-send-verification-otp";
import { useVerifyEmail } from "../hooks/use-verify-email";
import { verifyEmailSchema } from "../schemas";

type Props = React.ComponentProps<"div"> & {
  email: string;
};

export const VerifyEmailForm = ({ email, className, ...props }: Props) => {
  const { mutateAsync, isPending: isVerifying } = useVerifyEmail();
  const { mutate: resendOTP, isPending: isSendingOTP } =
    useSendVerificationOTP();

  const form = useAppForm({
    defaultValues: { otp: "" },
    validators: { onSubmit: verifyEmailSchema.omit({ email: true }) },
    onSubmit: async ({ value, formApi }) => {
      // On success the action redirects and resolves with nothing.
      applyActionResult(await mutateAsync({ email, otp: value.otp }), formApi);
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
          <form onSubmit={submitForm(form)}>
            <FieldGroup>
              <form.AppForm>
                <form.FormError />
              </form.AppForm>

              <form.AppField name="otp">
                {(field) => <field.OtpField />}
              </form.AppField>

              <form.AppForm>
                <form.SubmitButton submittingLabel="Verifying…">
                  Verify
                </form.SubmitButton>
              </form.AppForm>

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

"use client";

import { useForm } from "@tanstack/react-form";
import { AlertTriangleIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ButtonSpinner } from "~/components/button-spinner";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { toast } from "~/components/ui/toast";
import { ErrorMessage } from "~/constants/error-message";
import { useAuth } from "~/contexts/auth-context";
import { mapToFormError } from "~/utils/form";

import {
  useConfirmEmailCode,
  useRequestEmailChange,
} from "../../hooks/use-change-email";
import {
  confirmEmailCodeSchema,
  requestEmailChangeSchema,
} from "../../schemas/profile-schema";

type ActionResult =
  | {
      validationErrors?: { fieldErrors: Record<string, string[]> };
      serverError?: string;
    }
  | undefined;

/** Maps a next-safe-action result onto a TanStack form's submit errors.
 * Returns true when the action succeeded. */
function applyResult(
  result: ActionResult,
  formApi: {
    setErrorMap: (map: {
      onSubmit: { form: string; fields: Record<string, unknown> };
    }) => void;
  }
) {
  if (result?.validationErrors) {
    formApi.setErrorMap({
      onSubmit: {
        form: ErrorMessage.validation.failed,
        fields: mapToFormError(result.validationErrors.fieldErrors),
      },
    });
    return false;
  }
  if (result?.serverError) {
    formApi.setErrorMap({ onSubmit: { form: result.serverError, fields: {} } });
    return false;
  }
  return true;
}

const ErrorAlert = ({ message }: { message?: unknown }) =>
  message ? (
    <Alert className="border border-red-500/20 bg-red-500/10">
      <AlertTriangleIcon />
      <AlertTitle>Request Error</AlertTitle>
      <AlertDescription>{String(message)}</AlertDescription>
    </Alert>
  ) : null;

/**
 * Changing the address needs two codes: one sent to the current address (so a
 * borrowed session can't move the account) and one to the new address.
 */
export const EmailSettingsForm = () => {
  const { user } = useAuth();
  const router = useRouter();
  const [pending, setPending] = useState<{
    email: string;
    address: "current" | "new";
  } | null>(null);

  const requestChange = useRequestEmailChange();
  const confirmCode = useConfirmEmailCode();

  const requestForm = useForm({
    defaultValues: { newEmail: "" },
    validators: { onSubmit: requestEmailChangeSchema },
    onSubmit: async ({ value, formApi }) => {
      const result = await requestChange.mutateAsync(value);
      if (applyResult(result, formApi)) {
        setPending({ email: value.newEmail, address: "current" });
      }
    },
  });

  const codeForm = useForm({
    defaultValues: { otp: "" },
    validators: {
      onSubmit: confirmEmailCodeSchema.pick({ otp: true }),
    },
    onSubmit: async ({ value, formApi }) => {
      if (!pending) {
        return;
      }
      const result = await confirmCode.mutateAsync({
        newEmail: pending.email,
        address: pending.address,
        otp: value.otp,
      });
      if (!applyResult(result, formApi)) {
        return;
      }
      codeForm.reset();
      if (pending.address === "current") {
        setPending({ ...pending, address: "new" });
        return;
      }
      setPending(null);
      requestForm.reset();
      toast.add({ type: "success", description: "Email address updated." });
      router.refresh();
    },
  });

  if (pending) {
    const target = pending.address === "current" ? user.email : pending.email;
    return (
      <form
        className="grid gap-6"
        method="post"
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          codeForm.handleSubmit();
        }}
      >
        <FieldGroup>
          <codeForm.Subscribe selector={(s) => s.errorMap.onSubmit}>
            {(errors) => <ErrorAlert message={errors} />}
          </codeForm.Subscribe>
          <codeForm.Field name="otp">
            {(field) => (
              <Field
                data-invalid={
                  field.state.meta.isTouched && !field.state.meta.isValid
                }
              >
                <FieldLabel htmlFor="email-code">
                  Code sent to {target}
                </FieldLabel>
                <Input
                  autoComplete="one-time-code"
                  id="email-code"
                  inputMode="numeric"
                  maxLength={6}
                  name={field.name}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                  value={field.state.value}
                />
                <FieldDescription>
                  Step {pending.address === "current" ? 1 : 2} of 2
                </FieldDescription>
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </codeForm.Field>
          <div className="flex gap-2">
            <Button
              onClick={() => setPending(null)}
              type="button"
              variant="secondary"
            >
              Cancel
            </Button>
            <codeForm.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting]}>
              {([canSubmit, isSubmitting]) => (
                <ButtonSpinner disabled={!canSubmit} spin={isSubmitting}>
                  {isSubmitting ? "Confirming…" : "Confirm code"}
                </ButtonSpinner>
              )}
            </codeForm.Subscribe>
          </div>
        </FieldGroup>
      </form>
    );
  }

  return (
    <form
      className="grid gap-6"
      method="post"
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        requestForm.handleSubmit();
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="current-email">Current email</FieldLabel>
          <Input disabled id="current-email" value={user.email} />
        </Field>

        <requestForm.Subscribe selector={(s) => s.errorMap.onSubmit}>
          {(errors) => <ErrorAlert message={errors} />}
        </requestForm.Subscribe>

        <requestForm.Field name="newEmail">
          {(field) => (
            <Field
              data-invalid={
                field.state.meta.isTouched && !field.state.meta.isValid
              }
            >
              <FieldLabel htmlFor="new-email">New email</FieldLabel>
              <Input
                autoComplete="email"
                id="new-email"
                name={field.name}
                onBlur={field.handleBlur}
                onChange={(e) => field.handleChange(e.target.value)}
                placeholder="you@example.com"
                type="email"
                value={field.state.value}
              />
              <FieldError errors={field.state.meta.errors} />
            </Field>
          )}
        </requestForm.Field>

        <requestForm.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting]}>
          {([canSubmit, isSubmitting]) => (
            <ButtonSpinner disabled={!canSubmit} spin={isSubmitting}>
              {isSubmitting ? "Sending code…" : "Update email"}
            </ButtonSpinner>
          )}
        </requestForm.Subscribe>
      </FieldGroup>
    </form>
  );
};

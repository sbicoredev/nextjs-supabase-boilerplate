"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { useAppForm } from "~/components/form/use-app-form";
import { Button } from "~/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { toast } from "~/components/ui/toast";
import { OTP_LENGTH } from "~/constants/limits";
import { useAuth } from "~/contexts/auth-context";
import { applyActionResult, submitForm } from "~/utils/form";

import {
  useConfirmEmailCode,
  useRequestEmailChange,
} from "../../hooks/use-change-email";
import {
  confirmEmailCodeSchema,
  requestEmailChangeSchema,
} from "../../schemas/profile-schema";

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

  const requestForm = useAppForm({
    defaultValues: { newEmail: "" },
    validators: { onSubmit: requestEmailChangeSchema },
    onSubmit: async ({ value, formApi }) => {
      const result = await requestChange.mutateAsync(value);
      if (applyActionResult(result, formApi)) {
        setPending({ email: value.newEmail, address: "current" });
      }
    },
  });

  const codeForm = useAppForm({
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
      if (!applyActionResult(result, formApi)) {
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
      <form className="grid gap-6" onSubmit={submitForm(codeForm)}>
        <FieldGroup>
          <codeForm.AppForm>
            <codeForm.FormError />
          </codeForm.AppForm>
          <codeForm.AppField name="otp">
            {(field) => (
              <field.TextField
                autoComplete="one-time-code"
                description={`Step ${pending.address === "current" ? 1 : 2} of 2`}
                id="email-code"
                inputMode="numeric"
                label={`Code sent to ${target}`}
                maxLength={OTP_LENGTH}
                required={false}
              />
            )}
          </codeForm.AppField>
          <div className="flex gap-2">
            <Button
              onClick={() => setPending(null)}
              type="button"
              variant="secondary"
            >
              Cancel
            </Button>
            <codeForm.AppForm>
              <codeForm.SubmitButton submittingLabel="Confirming…">
                Confirm code
              </codeForm.SubmitButton>
            </codeForm.AppForm>
          </div>
        </FieldGroup>
      </form>
    );
  }

  return (
    <form className="grid gap-6" onSubmit={submitForm(requestForm)}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="current-email">Current email</FieldLabel>
          <Input disabled id="current-email" value={user.email} />
        </Field>

        <requestForm.AppForm>
          <requestForm.FormError />
        </requestForm.AppForm>

        <requestForm.AppField name="newEmail">
          {(field) => (
            <field.TextField
              autoComplete="email"
              id="new-email"
              label="New email"
              placeholder="you@example.com"
              required={false}
              type="email"
            />
          )}
        </requestForm.AppField>

        <requestForm.AppForm>
          <requestForm.SubmitButton submittingLabel="Sending code…">
            Update email
          </requestForm.SubmitButton>
        </requestForm.AppForm>
      </FieldGroup>
    </form>
  );
};

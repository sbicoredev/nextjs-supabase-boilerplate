"use client";

import { useAppForm } from "~/components/form/use-app-form";
import { FieldGroup } from "~/components/ui/field";
import { applyActionResult } from "~/utils/form";

import { useChangePassword } from "../../hooks/use-change-password";
import { updatePasswordSchema } from "../../schemas/profile-schema";

export const PasswordUpdateForm = () => {
  const { mutateAsync } = useChangePassword();

  const form = useAppForm({
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
    validators: { onSubmit: updatePasswordSchema },
    onSubmit: async ({ value, formApi }) => {
      applyActionResult(await mutateAsync(value), formApi);
    },
  });

  return (
    <form
      method="post"
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        form.handleSubmit();
      }}
    >
      <FieldGroup>
        <form.AppForm>
          <form.FormError />
        </form.AppForm>

        <form.AppField name="currentPassword">
          {(field) => (
            <field.TextField
              autoComplete="current-password"
              label="Current Password"
              type="password"
            />
          )}
        </form.AppField>

        <form.AppField name="newPassword">
          {(field) => (
            <field.TextField
              autoComplete="new-password"
              label="New Password"
              type="password"
            />
          )}
        </form.AppField>

        <form.AppField name="confirmPassword">
          {(field) => (
            <field.TextField
              autoComplete="new-password"
              label="Confirm Password"
              type="password"
            />
          )}
        </form.AppField>

        <form.AppForm>
          <form.SubmitButton submittingLabel="Updating...">
            Update
          </form.SubmitButton>
        </form.AppForm>
      </FieldGroup>
    </form>
  );
};

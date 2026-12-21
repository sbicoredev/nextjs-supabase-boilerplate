"use client";

import { useAppForm } from "~/components/form/use-app-form";
import { FieldGroup } from "~/components/ui/field";
import { useAuth } from "~/contexts/auth-context";
import { applyActionResult, submitForm } from "~/utils/form";

import { useUpdateProfile } from "../../hooks/use-update-profile";
import { updateProfileSchema } from "../../schemas/profile-schema";
import { AvatarUpload } from "./avatar-upload";

export const AccountDetailsForm = () => {
  const { user } = useAuth();
  const { mutateAsync } = useUpdateProfile();

  const form = useAppForm({
    defaultValues: { name: user.name ?? "" },
    validators: { onSubmit: updateProfileSchema },
    onSubmit: async ({ value, formApi }) => {
      applyActionResult(await mutateAsync(value), formApi);
    },
  });

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <FieldGroup>
        <AvatarUpload />
        <form className="grid gap-6" onSubmit={submitForm(form)}>
          <form.AppForm>
            <form.FormError />
          </form.AppForm>

          <form.AppField name="name">
            {(field) => (
              <field.TextField
                autoComplete="name"
                label="Name"
                placeholder="Jhon Doe"
              />
            )}
          </form.AppField>

          <form.AppForm>
            <form.SubmitButton submittingLabel="Updating...">
              Update
            </form.SubmitButton>
          </form.AppForm>
        </form>
      </FieldGroup>
    </div>
  );
};

"use client";

import { useForm } from "@tanstack/react-form";
import { AlertTriangleIcon } from "lucide-react";

import { ButtonSpinner } from "~/components/button-spinner";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { ErrorMessage } from "~/constants/error-message";
import { useAuth } from "~/contexts/auth-context";
import { mapToFormError } from "~/utils/form";

import { useUpdateProfile } from "../../hooks/use-update-profile";
import { updateProfileSchema } from "../../schemas/profile-schema";
import { AvatarUpload } from "./avatar-upload";

export const AccountDetailsForm = () => {
  const { user } = useAuth();
  const { mutateAsync, isSuccess } = useUpdateProfile();

  const form = useForm({
    defaultValues: {
      name: user.name ?? "",
    },
    validators: { onSubmit: updateProfileSchema },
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
    <div className="grid gap-6 md:grid-cols-2">
      <FieldGroup>
        <AvatarUpload />
        <form
          className="grid gap-6"
          method="post"
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            form.handleSubmit();
          }}
        >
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
                    placeholder="Jhon Doe"
                    required
                    value={field.state.value}
                  />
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
                {isSubmitting ? "Updating..." : "Update"}
              </ButtonSpinner>
            )}
          </form.Subscribe>
        </form>
      </FieldGroup>
    </div>
  );
};

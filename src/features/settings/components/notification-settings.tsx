"use client";

import { useForm } from "@tanstack/react-form";
import { AlertTriangleIcon } from "lucide-react";

import { ButtonSpinner } from "~/components/button-spinner";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "~/components/ui/field";
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group";
import { Separator } from "~/components/ui/separator";
import { Switch } from "~/components/ui/switch";
import { ErrorMessage } from "~/constants/error-message";
import { updatePreferencesSchema } from "~/features/notification/schemas";
import type {
  NotificationChannel,
  NotificationPreferences,
} from "~/features/notification/types";
import { mapToFormError } from "~/utils/form";

import { useUpdateNotificationPreferences } from "../hooks/use-update-notification-preferences";

const CHANNEL_OPTIONS: { value: NotificationChannel; label: string }[] = [
  { value: "all", label: "All new messages" },
  { value: "mentions", label: "Direct messages and mentions" },
  { value: "none", label: "Nothing" },
];

const EMAIL_OPTIONS = [
  {
    name: "communicationEmails",
    label: "Communication emails",
    description: "Receive emails about your account activity.",
  },
  {
    name: "socialEmails",
    label: "Social emails",
    description: "Receive emails for friend requests, follows, and more.",
  },
  {
    name: "marketingEmails",
    label: "Marketing emails",
    description: "Receive emails about new products, features, and more.",
  },
] as const;

type Props = {
  /** Loaded from the database by the settings page. */
  defaultValues: NotificationPreferences;
};

export const NotificationSettings = ({ defaultValues }: Props) => {
  const { mutateAsync } = useUpdateNotificationPreferences();

  const form = useForm({
    defaultValues: {
      type: defaultValues.type,
      mobile: defaultValues.mobile,
      communicationEmails: defaultValues.communicationEmails,
      socialEmails: defaultValues.socialEmails,
      marketingEmails: defaultValues.marketingEmails,
    },
    validators: { onSubmit: updatePreferencesSchema },
    onSubmit: async ({ value, formApi }) => {
      const result = await mutateAsync(value);
      if (result?.validationErrors) {
        formApi.setErrorMap({
          onSubmit: {
            form: ErrorMessage.validation.failed,
            fields: mapToFormError(result.validationErrors.fieldErrors),
          },
        });
      } else if (result?.serverError) {
        formApi.setErrorMap({
          onSubmit: { form: result.serverError, fields: {} },
        });
      }
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-medium">Notifications</h3>
        <p className="text-sm text-muted-foreground">
          Configure how you receive notifications.
        </p>
      </div>
      <Separator />
      <form
        className="space-y-8"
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
              errors ? (
                <Alert className="border border-red-500/20 bg-red-500/10">
                  <AlertTriangleIcon />
                  <AlertTitle>Request Error</AlertTitle>
                  <AlertDescription>{errors.toString()}</AlertDescription>
                </Alert>
              ) : null
            }
          </form.Subscribe>

          <form.Field name="type">
            {(field) => {
              const isInvalid =
                field.state.meta.isTouched && !field.state.meta.isValid;
              return (
                <FieldSet className="w-full max-w-xs">
                  <FieldLegend variant="label">Notify me about…</FieldLegend>
                  <RadioGroup
                    name={field.name}
                    onValueChange={(value) =>
                      field.handleChange(value as NotificationChannel)
                    }
                    value={field.state.value}
                  >
                    {CHANNEL_OPTIONS.map((option) => (
                      <Field
                        data-invalid={isInvalid}
                        key={option.value}
                        orientation="horizontal"
                      >
                        <RadioGroupItem
                          id={`channel-${option.value}`}
                          value={option.value}
                        />
                        <FieldLabel
                          className="font-normal"
                          htmlFor={`channel-${option.value}`}
                        >
                          {option.label}
                        </FieldLabel>
                      </Field>
                    ))}
                  </RadioGroup>
                  <FieldError errors={field.state.meta.errors} />
                </FieldSet>
              );
            }}
          </form.Field>

          <Separator />

          <FieldSet>
            <FieldLegend variant="label">Email notifications</FieldLegend>
            {EMAIL_OPTIONS.map((option) => (
              <form.Field key={option.name} name={option.name}>
                {(field) => (
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldLabel htmlFor={field.name}>
                        {option.label}
                      </FieldLabel>
                      <FieldDescription>{option.description}</FieldDescription>
                    </FieldContent>
                    <Switch
                      checked={field.state.value}
                      id={field.name}
                      onCheckedChange={field.handleChange}
                    />
                  </Field>
                )}
              </form.Field>
            ))}
            <Field orientation="horizontal">
              <FieldContent>
                <FieldLabel htmlFor="securityEmails">
                  Security emails
                </FieldLabel>
                <FieldDescription>
                  Verification codes and account alerts. These can't be turned
                  off.
                </FieldDescription>
              </FieldContent>
              <Switch checked disabled id="securityEmails" />
            </Field>
          </FieldSet>

          <form.Field name="mobile">
            {(field) => (
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor={field.name}>
                    Use different settings for my mobile devices
                  </FieldLabel>
                  <FieldDescription>
                    Stored with your preferences for when mobile push is added.
                  </FieldDescription>
                </FieldContent>
                <Switch
                  checked={field.state.value}
                  id={field.name}
                  onCheckedChange={field.handleChange}
                />
              </Field>
            )}
          </form.Field>

          <form.Subscribe
            selector={(state) => [state.canSubmit, state.isSubmitting]}
          >
            {([canSubmit, isSubmitting]) => (
              <ButtonSpinner disabled={!canSubmit} spin={isSubmitting}>
                {isSubmitting ? "Saving…" : "Update notifications"}
              </ButtonSpinner>
            )}
          </form.Subscribe>
        </FieldGroup>
      </form>
    </div>
  );
};

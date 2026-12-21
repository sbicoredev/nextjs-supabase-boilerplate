"use client";

import { AlertTriangleIcon } from "lucide-react";

import { ButtonSpinner } from "~/components/button-spinner";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "~/components/ui/input-otp";
import { OTP_LENGTH } from "~/constants/limits";

import { useFieldContext, useFormContext } from "./form-context";

type TextFieldProps = {
  label: string;
  /** DOM id; defaults to the field name. Set it when a test or link depends on it. */
  id?: string;
  type?: React.HTMLInputTypeAttribute;
  placeholder?: string;
  autoComplete?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  maxLength?: number;
  required?: boolean;
  /** Help text under the input. */
  description?: React.ReactNode;
  /** Something next to the label, e.g. a "Forgot password?" link. */
  labelAction?: React.ReactNode;
};

/** A labelled input with its validation error, bound to the surrounding field. */
export function TextField({
  label,
  id,
  type = "text",
  placeholder,
  autoComplete,
  inputMode,
  maxLength,
  required = true,
  description,
  labelAction,
}: TextFieldProps) {
  const field = useFieldContext<string>();
  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
  const inputId = id ?? field.name;
  const labelElement = <FieldLabel htmlFor={inputId}>{label}</FieldLabel>;

  return (
    <Field data-invalid={isInvalid}>
      {labelAction ? (
        <div className="flex items-center">
          {labelElement}
          {labelAction}
        </div>
      ) : (
        labelElement
      )}
      <Input
        aria-invalid={isInvalid}
        autoComplete={autoComplete}
        id={inputId}
        inputMode={inputMode}
        maxLength={maxLength}
        name={field.name}
        onBlur={field.handleBlur}
        onChange={(e) => field.handleChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        type={type}
        value={field.state.value ?? ""}
      />
      <FieldError errors={field.state.meta.errors} />
      {description ? <FieldDescription>{description}</FieldDescription> : null}
    </Field>
  );
}

/**
 * The one-time code input. "spread" is the wide layout for full-page forms
 * (one box per digit, spaced out); "compact" is a single centered group.
 */
export function OtpField({
  label,
  layout = "compact",
}: {
  label?: string;
  layout?: "spread" | "compact";
}) {
  const field = useFieldContext<string>();
  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
  const slots = Array.from({ length: OTP_LENGTH }, (_, index) => index);

  return (
    <Field data-invalid={isInvalid}>
      {label ? <FieldLabel htmlFor={field.name}>{label}</FieldLabel> : null}
      <InputOTP
        className={layout === "spread" ? "bg-secondary" : undefined}
        id={field.name}
        maxLength={OTP_LENGTH}
        onBlur={field.handleBlur}
        onChange={field.handleChange}
        value={field.state.value}
      >
        {layout === "spread" ? (
          <InputOTPGroup className="gap-be w-full justify-between">
            {slots.map((index) => (
              <InputOTPGroup key={index}>
                <InputOTPSlot className="size-12" index={index} />
              </InputOTPGroup>
            ))}
          </InputOTPGroup>
        ) : (
          <InputOTPGroup className="min-w-full place-content-center">
            {slots.map((index) => (
              <InputOTPSlot index={index} key={index} />
            ))}
          </InputOTPGroup>
        )}
      </InputOTP>
      <FieldError errors={field.state.meta.errors} />
    </Field>
  );
}

/** Submit button that is disabled while invalid and spins while submitting. */
export function SubmitButton({
  children,
  submittingLabel,
  variant,
}: {
  children: string;
  submittingLabel?: string;
  variant?: React.ComponentProps<typeof ButtonSpinner>["variant"];
}) {
  const form = useFormContext();
  return (
    <form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting] as const}>
      {([canSubmit, isSubmitting]) => (
        <ButtonSpinner
          disabled={!canSubmit}
          spin={isSubmitting}
          variant={variant}
        >
          {/* biome-ignore lint/suspicious/noLeakedRender: explain */}
          {isSubmitting ? (submittingLabel ?? children) : children}
        </ButtonSpinner>
      )}
    </form.Subscribe>
  );
}

/** The form-level error set by `applyActionResult` (a string); nothing otherwise. */
export function FormError() {
  const form = useFormContext();
  return (
    <form.Subscribe selector={(s) => s.errorMap.onSubmit}>
      {(error) =>
        typeof error === "string" && error ? (
          <Alert className="border border-red-500/20 bg-red-500/10">
            <AlertTriangleIcon />
            <AlertTitle>Request Error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null
      }
    </form.Subscribe>
  );
}

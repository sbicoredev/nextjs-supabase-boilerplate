import type { FormEvent } from "react";

import { ErrorMessage } from "~/constants/error-message";

type FieldErrors = Record<string, string[] | undefined>;

/** Maps a flat record of field errors to TanStack Form's per-field error shape. */
function mapToFormError(fieldErrors: FieldErrors) {
  return Object.fromEntries(
    Object.entries(fieldErrors).map(([name, messages]) => [
      name,
      [{ message: messages?.[0] ?? ErrorMessage.validation.failed }],
    ])
  );
}

type FormLike = {
  setErrorMap: (map: {
    onSubmit: { form: string; fields: Record<string, unknown> };
  }) => void;
};

/**
 * Shows a failed Server Action result on a TanStack form: field errors on the
 * fields, anything else as the form-level error. Returns true when the result
 * is a success, so callers can continue.
 */
export function applyActionResult(
  result:
    | {
        serverError?: string;
        validationErrors?: { fieldErrors: FieldErrors };
      }
    | undefined,
  formApi: FormLike
): boolean {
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

/** `<form onSubmit={submitForm(form)}>`: stops the native submit. */
export const submitForm =
  (form: { handleSubmit: () => unknown }) => (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    form.handleSubmit();
  };

/** "Touched and invalid": when a field should show its error state. */
export const isFieldInvalid = (field: {
  state: { meta: { isTouched: boolean; isValid: boolean } };
}) => field.state.meta.isTouched && !field.state.meta.isValid;

import { createFormHook } from "@tanstack/react-form";

import { FormError, OtpField, SubmitButton, TextField } from "./fields";
import { fieldContext, formContext } from "./form-context";

/**
 * `useForm` with the app's field components attached:
 *
 *   <form.AppField name="email">
 *     {(field) => <field.TextField label="Email" type="email" />}
 *   </form.AppField>
 *   <form.AppForm><form.FormError /><form.SubmitButton>Save</form.SubmitButton></form.AppForm>
 */
export const { useAppForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { OtpField, TextField },
  formComponents: { SubmitButton, FormError },
});

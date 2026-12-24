# Forms

Forms use [TanStack Form](https://tanstack.com/form) with the same Zod schema the
Server Action validates with. `useAppForm` attaches the shared field components,
so most forms need no custom markup.

| Piece                       | Where                                        | What it does                                                |
| --------------------------- | -------------------------------------------- | ----------------------------------------------------------- |
| `useAppForm`                | `src/shared/components/form/use-app-form.ts` | `useForm` plus `AppField`, `AppForm` and the components     |
| `TextField`, `OtpField`     | `src/shared/components/form/fields.tsx`      | Label, input and error, bound to the surrounding field      |
| `SubmitButton`, `FormError` | `src/shared/components/form/fields.tsx`      | Submit button with a spinner; the form-level error banner   |
| `FormErrorAlert`            | `src/shared/components/form-error-alert.tsx` | The banner itself, for forms that don't use `useAppForm`    |
| `ForgotPasswordLink`        | `src/shared/components/`                     | The link that sits beside a password label                  |
| `useServerAction`           | `src/shared/hooks/use-server-action.ts`      | Calls a Server Action and treats a failed result as failure |
| `applyActionResult`         | `src/shared/utils/form.ts`                   | Puts a failed result on the form; returns `true` on success |
| `submitForm`                | `src/shared/utils/form.ts`                   | `onSubmit` handler that stops the native submit             |
| `isFieldInvalid`            | `src/shared/utils/form.ts`                   | "Touched and invalid", for fields that aren't a `TextField` |

## Adding a form

1. **Schema** in the feature's schemas file. Reuse `~/lib/validators/common`.
   A schema never contains `userId`.
2. **Action** built on the client that matches who may call it
   (see [Server actions](../architecture/server-actions.md)).
3. **Hook** around `useServerAction`. A form shows errors itself, so turn off
   the error toast:

   ```ts
   export const useCreateThing = () =>
     useServerAction(createThingAction, {
       toastErrors: false,
       successMessage: "Saved.",
     });
   ```

4. **Component:**

   ```tsx
   const { mutateAsync } = useCreateThing();

   const form = useAppForm({
     defaultValues: { name: "" },
     validators: { onSubmit: thingSchema },
     onSubmit: async ({ value, formApi }) => {
       applyActionResult(await mutateAsync(value), formApi);
     },
   });

   return (
     <form onSubmit={submitForm(form)}>
       <FieldGroup>
         <form.AppForm>
           <form.FormError />
         </form.AppForm>

         <form.AppField name="name">
           {(field) => <field.TextField label="Name" autoComplete="name" />}
         </form.AppField>

         <form.AppForm>
           <form.SubmitButton submittingLabel="Saving…">Save</form.SubmitButton>
         </form.AppForm>
       </FieldGroup>
     </form>
   );
   ```

## Behavior worth knowing

- Validation runs on submit, so errors don't appear while someone is typing.
- A failed action (`serverError` or `validationErrors`) still **resolves** the
  mutation. `successMessage`, `invalidate`, `refresh` and `onSuccess` of
  `useServerAction` are skipped for it, but code you write after `mutateAsync`
  must check the result: `if (!applyActionResult(result, formApi)) return;`.
- A password confirmation only has to match. Strength rules apply to the
  password field, so a weak password is reported once.

## Testing a form

Mock the feature's action module, render the real component with
`renderWithQuery` (`src/shared/test/render-with-query.tsx`), type with
`user-event`, and assert on what the user sees and what the action received.

- `required` and `type="email"` make the browser block the submit. Use
  `fireEvent.submit(getForm(container))` to reach the schema errors.
- Always assert that a failed result does **not** take the success path.
- `vitest.setup.ts` already stubs `useRouter`.

See `src/features/auth/components/signin-form.test.tsx`.

"use client";

import Link from "next/link";
import { useState } from "react";

import { ButtonSpinner } from "~/components/button-spinner";
import { useAppForm } from "~/components/form/use-app-form";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";
import { FieldGroup } from "~/components/ui/field";
import { AUTH_ROUTES } from "~/constants/auth";
import { applyActionResult } from "~/utils/form";

import { useDeleteAccount } from "../../hooks/use-delete-account";
import { deleteAccountSchema } from "../../schemas/profile-schema";

export const DeleteAccountDialog = () => {
  const { mutateAsync, isPending } = useDeleteAccount();
  const [open, setOpen] = useState(false);
  const closeDialog = () => setOpen(false);

  const form = useAppForm({
    defaultValues: {} as { password?: string },
    validators: { onSubmit: deleteAccountSchema },
    onSubmit: async ({ value, formApi }) => {
      applyActionResult(
        await mutateAsync({
          // Blank for accounts without a password (Google/GitHub sign-in).
          password: value.password || undefined,
        }),
        formApi
      );
    },
  });

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger
        render={
          <ButtonSpinner spin={isPending} variant={"destructive"}>
            Delete Account
          </ButtonSpinner>
        }
      />

      <DialogContent>
        <DialogTitle>Are you sure to delete?</DialogTitle>
        <DialogDescription className="text-justify">
          Once your account is deleted, all of its resources and data will also
          be permanently deleted. Please enter your password to confirm you
          would like to permanently delete your account. If you signed up with
          Google or GitHub and never set a password, leave it blank.
        </DialogDescription>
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

            <form.AppField name="password">
              {(field) => (
                <field.TextField
                  autoComplete="current-password"
                  label="Password"
                  labelAction={
                    <Button
                      className="ms-auto h-4 p-0"
                      nativeButton={false}
                      render={<Link href={AUTH_ROUTES.forgotPassword} />}
                      type="button"
                      variant="link"
                    >
                      Forgot your password?
                    </Button>
                  }
                  required={false}
                  type="password"
                />
              )}
            </form.AppField>
          </FieldGroup>
          <DialogFooter className="mt-4 gap-2">
            <DialogClose
              onClick={closeDialog}
              render={<Button variant="secondary" />}
            >
              Cancel
            </DialogClose>

            <form.AppForm>
              <form.SubmitButton
                submittingLabel="Deleting..."
                variant="destructive"
              >
                Delete account
              </form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

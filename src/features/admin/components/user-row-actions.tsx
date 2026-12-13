"use client";

import { useState } from "react";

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

import {
  useBanUser,
  useRemoveUser,
  useRevokeUserSessions,
  useUnbanUser,
} from "../hooks/use-admin-actions";

type Props = {
  userId: string;
  email: string;
  banned: boolean;
  isSelf: boolean;
};

const Confirm = ({
  trigger,
  title,
  description,
  confirmLabel,
  onConfirm,
  pending,
}: {
  trigger: string;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  pending: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const handleConfirm = () => {
    onConfirm();
    setOpen(false);
  };
  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger render={<Button size="xs" variant="outline" />}>
        {trigger}
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <DialogFooter className="gap-2">
          <DialogClose render={<Button variant="secondary" />}>
            Cancel
          </DialogClose>
          <Button
            disabled={pending}
            onClick={handleConfirm}
            variant="destructive"
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export const UserRowActions = ({ userId, email, banned, isSelf }: Props) => {
  const ban = useBanUser();
  const unban = useUnbanUser();
  const remove = useRemoveUser();
  const revoke = useRevokeUserSessions();

  const handleRevoke = () => revoke.mutate({ userId });
  const handleUnban = () => unban.mutate({ userId });
  const handleBan = () => ban.mutate({ userId });
  const handleRemove = () => remove.mutate({ userId });

  if (isSelf) {
    return <span className="text-xs text-muted-foreground">You</span>;
  }

  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Confirm
        confirmLabel="Revoke"
        description={`Signs ${email} out of every device. They can sign in again.`}
        onConfirm={handleRevoke}
        pending={revoke.isPending}
        title="Revoke all sessions?"
        trigger="Revoke sessions"
      />
      {banned ? (
        <Button
          disabled={unban.isPending}
          onClick={handleUnban}
          size="xs"
          variant="outline"
        >
          Unban
        </Button>
      ) : (
        <Confirm
          confirmLabel="Ban"
          description={`${email} will be signed out and unable to sign in until unbanned.`}
          onConfirm={handleBan}
          pending={ban.isPending}
          title="Ban this user?"
          trigger="Ban"
        />
      )}
      <Confirm
        confirmLabel="Delete"
        description={`Permanently deletes ${email} and all of their data. This can't be undone.`}
        onConfirm={handleRemove}
        pending={remove.isPending}
        title="Delete this user?"
        trigger="Delete"
      />
    </div>
  );
};

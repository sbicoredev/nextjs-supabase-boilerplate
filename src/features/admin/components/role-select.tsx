"use client";

import type { ChangeEvent } from "react";

import { ROLES } from "~/constants/auth";

import { useSetUserRole } from "../hooks/use-admin-actions";

type Props = {
  userId: string;
  role: string | null | undefined;
  disabled?: boolean;
};

/** Native select on purpose: accessible by default and trivial to test. */
export const RoleSelect = ({ userId, role, disabled }: Props) => {
  const { mutate, isPending } = useSetUserRole();
  const handleChange = (e: ChangeEvent<HTMLSelectElement>) =>
    mutate({ userId, role: e.target.value as (typeof ROLES)[number] });
  return (
    <select
      aria-label="Role"
      className="h-8 rounded-md border bg-background px-2 text-sm disabled:opacity-50"
      defaultValue={role ?? "user"}
      disabled={disabled || isPending}
      onChange={handleChange}
    >
      {ROLES.map((r) => (
        <option key={r} value={r}>
          {r}
        </option>
      ))}
    </select>
  );
};

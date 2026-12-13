import type { ROLES } from "~/constants/auth";

type Role = (typeof ROLES)[number];

export type PermissionRow = {
  resource: string;
  action: string;
  roles: Record<Role, boolean>;
};

/**
 * For display on /dashboard/permissions. ENFORCEMENT lives in the database (RLS
 * policies and the `private.admin_*` functions), so update this list when you
 * change those.
 */
const STATEMENTS: [resource: string, action: string, userAllowed: boolean][] = [
  ["own profile", "read and update", true],
  ["own sessions", "list and revoke", true],
  ["own notifications", "read and delete", true],
  ["user", "list", false],
  ["user", "set role", false],
  ["user", "ban and unban", false],
  ["user", "delete", false],
  ["user", "revoke sessions", false],
];

export function roleStatements(): PermissionRow[] {
  return STATEMENTS.map(([resource, action, userAllowed]) => ({
    resource,
    action,
    roles: { admin: true, user: userAllowed },
  }));
}

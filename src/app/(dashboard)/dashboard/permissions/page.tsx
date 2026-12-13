import { CheckIcon, MinusIcon } from "lucide-react";
import type { Metadata } from "next";

import { Container } from "~/components/container";
import { ROLES } from "~/constants/auth";
import { roleStatements } from "~/lib/permissions";
import { requireAdmin } from "~/server/auth/guards";

export const metadata: Metadata = {
  title: "Permissions",
};

export default async function PermissionsPage() {
  await requireAdmin();
  const matrix = roleStatements();

  return (
    <Container>
      <div className="mb-4 space-y-1">
        <h3 className="text-lg font-medium">Permissions</h3>
        <p className="text-muted-foreground">
          What each role can do. Roles are enforced by the database (row level
          security and the private admin functions); change them on the Users
          page.
        </p>
      </div>
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground uppercase">
            <tr>
              <th className="px-4 py-2 font-medium" scope="col">
                Permission
              </th>
              {ROLES.map((role) => (
                <th
                  className="px-4 py-2 text-center font-medium"
                  key={role}
                  scope="col"
                >
                  {role}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {matrix.map((row) => (
              <tr key={`${row.resource}:${row.action}`}>
                <td className="px-4 py-2 font-mono text-xs">
                  {row.resource}:{row.action}
                </td>
                {ROLES.map((role) => (
                  <td className="px-4 py-2 text-center" key={role}>
                    {row.roles[role] ? (
                      <CheckIcon
                        aria-label="Allowed"
                        className="mx-auto size-4 text-emerald-600"
                      />
                    ) : (
                      <MinusIcon
                        aria-label="Not allowed"
                        className="mx-auto size-4 text-muted-foreground/50"
                      />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Container>
  );
}

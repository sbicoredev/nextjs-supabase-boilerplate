import Link from "next/link";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";

import { PAGE_SIZE } from "../schemas";
import { RoleSelect } from "./role-select";
import { UserRowActions } from "./user-row-actions";

type Row = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  role?: string | null;
  banned?: boolean | null;
  createdAt: Date | string;
};

type Props = {
  users: Row[];
  total: number;
  page: number;
  q: string;
  currentUserId: string;
};

const pageHref = (page: number, q: string) => {
  const params = new URLSearchParams();
  if (q) {
    params.set("q", q);
  }
  params.set("page", String(page));
  return `/dashboard/users?${params.toString()}`;
};

export const UsersTable = ({ users, total, page, q, currentUserId }: Props) => {
  const pageCount = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  return (
    <div className="space-y-4">
      <form
        action="/dashboard/users"
        className="flex max-w-md gap-2"
        method="get"
      >
        <input
          aria-label="Search by email"
          className="h-9 flex-1 rounded-md border bg-background px-3 text-sm"
          defaultValue={q}
          name="q"
          placeholder="Search by email…"
          type="search"
        />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>

      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground uppercase">
            <tr>
              <th className="px-4 py-2 font-medium" scope="col">
                User
              </th>
              <th className="px-4 py-2 font-medium" scope="col">
                Role
              </th>
              <th className="px-4 py-2 font-medium" scope="col">
                Status
              </th>
              <th className="px-4 py-2 font-medium" scope="col">
                Joined
              </th>
              <th className="px-4 py-2 text-right font-medium" scope="col">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {users.length === 0 ? (
              <tr>
                <td
                  className="px-4 py-8 text-center text-muted-foreground"
                  colSpan={5}
                >
                  No users found.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium">{u.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {u.email}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <RoleSelect
                      disabled={u.id === currentUserId}
                      role={u.role}
                      userId={u.id}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {u.banned ? (
                        <Badge variant="destructive">Banned</Badge>
                      ) : null}
                      <Badge
                        variant={u.emailVerified ? "secondary" : "outline"}
                      >
                        {u.emailVerified ? "Verified" : "Unverified"}
                      </Badge>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(u.createdAt).toLocaleDateString("en-US")}
                  </td>
                  <td className="px-4 py-3">
                    <UserRowActions
                      banned={Boolean(u.banned)}
                      email={u.email}
                      isSelf={u.id === currentUserId}
                      userId={u.id}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          Page {page} of {pageCount} · {total} user{total === 1 ? "" : "s"}
        </span>
        <div className="flex gap-2">
          <Button
            disabled={page <= 1}
            nativeButton={false}
            render={<Link href={pageHref(page - 1, q)} />}
            size="sm"
            variant="outline"
          >
            Previous
          </Button>
          <Button
            disabled={page >= pageCount}
            nativeButton={false}
            render={<Link href={pageHref(page + 1, q)} />}
            size="sm"
            variant="outline"
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
};

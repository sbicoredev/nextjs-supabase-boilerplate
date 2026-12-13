import type { Metadata } from "next";

import { Container } from "~/components/container";
import { listUsersQuerySchema, UsersTable } from "~/features/admin";
import { listUsers } from "~/features/admin/server/admin-service";
import { requireAdmin } from "~/server/auth/guards";

export const metadata: Metadata = {
  title: "Users",
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function UsersPage({ searchParams }: Props) {
  const { user: admin, claims } = await requireAdmin();
  const raw = await searchParams;
  const { q, page } = listUsersQuerySchema.parse({
    q: Array.isArray(raw.q) ? raw.q[0] : raw.q,
    page: Array.isArray(raw.page) ? raw.page[0] : raw.page,
  });
  const { users, total } = await listUsers({ q, page }, claims);

  return (
    <Container>
      <div className="mb-4 space-y-1">
        <h3 className="text-lg font-medium">Users</h3>
        <p className="text-muted-foreground">
          Manage roles, bans and sessions.
        </p>
      </div>
      <UsersTable
        currentUserId={admin.id}
        page={page}
        q={q}
        total={total}
        users={users}
      />
    </Container>
  );
}

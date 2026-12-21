import "server-only";

import { count, desc, eq, ilike } from "drizzle-orm";

import type { Tx } from "../client";
import { profiles } from "../schema";

/**
 * Queries on `app.profiles`, shared by the auth, settings, admin and storage
 * code. They take a transaction from `withRls`, so RLS limits what they see.
 * Services orchestrate; only repositories build queries.
 */

async function findById(tx: Tx, id: string) {
  const [row] = await tx
    .select()
    .from(profiles)
    .where(eq(profiles.id, id))
    .limit(1);
  return row;
}

function updateName(tx: Tx, id: string, name: string) {
  return tx.update(profiles).set({ name }).where(eq(profiles.id, id));
}

/** Locks the row, so two concurrent uploads cannot both replace the same file. */
async function lockAvatarPath(tx: Tx, id: string) {
  const [row] = await tx
    .select({ avatarPath: profiles.avatarPath })
    .from(profiles)
    .where(eq(profiles.id, id))
    .for("update");
  return row?.avatarPath ?? null;
}

function setAvatarPath(tx: Tx, id: string, path: string | null) {
  return tx
    .update(profiles)
    .set({ avatarPath: path, avatarUrl: null })
    .where(eq(profiles.id, id));
}

/** Escapes LIKE wildcards so the search term is taken literally. */
const escapeLike = (term: string) => term.replaceAll(/[\\%_]/gu, "\\$&");

async function search(
  tx: Tx,
  { q, limit, offset }: { q: string; limit: number; offset: number }
) {
  const filter = q ? ilike(profiles.email, `%${escapeLike(q)}%`) : undefined;
  const rows = await tx
    .select()
    .from(profiles)
    .where(filter)
    .orderBy(desc(profiles.createdAt))
    .limit(limit)
    .offset(offset);
  const [total] = await tx
    .select({ value: count() })
    .from(profiles)
    .where(filter);
  return { rows, total: total?.value ?? 0 };
}

export const profilesRepo = {
  findById,
  updateName,
  lockAvatarPath,
  setAvatarPath,
  search,
};

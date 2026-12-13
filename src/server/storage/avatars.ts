import "server-only";

import type { JwtPayload } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";

import { profiles } from "~/features/auth/server/db-schema";
import { reportError } from "~/lib/error-reporter";
import { ActionError } from "~/server/actions/action-error";
import { withRls } from "~/server/db/client";
import {
  createAdminClient,
  createSessionClient,
} from "~/server/supabase/clients";

import { AVATAR_MAX_BYTES, detectImageType } from "./image-type";

export const AVATAR_BUCKET = "avatars";

/** Replace the signed-in user's picture, or remove it when `file` is null. */
export async function setAvatar(claims: JwtPayload, file: File | null) {
  // The user's own client, so the Storage RLS policies apply.
  const bucket = (await createSessionClient()).storage.from(AVATAR_BUCKET);
  let path: string | null = null;

  if (file) {
    if (file.size > AVATAR_MAX_BYTES) {
      throw new ActionError("Choose an image of 2 MB or less.");
    }
    const data = new Uint8Array(await file.arrayBuffer());
    const type = detectImageType(data);
    if (!type) {
      throw new ActionError("Choose a PNG, JPEG or WebP image.");
    }
    // Never the client's file name.
    path = `${claims.sub}/${crypto.randomUUID()}.${type.ext}`;
    const { error } = await bucket.upload(path, data, {
      contentType: type.mime,
    });
    if (error) {
      reportError(error, { scope: "avatar-upload" });
      throw new ActionError("Upload failed. Please try again.");
    }
  }

  const previous = await withRls(claims, async (tx) => {
    const [row] = await tx
      .select({ avatarPath: profiles.avatarPath })
      .from(profiles)
      .where(eq(profiles.id, claims.sub));
    await tx
      .update(profiles)
      .set({ avatarPath: path, avatarUrl: null })
      .where(eq(profiles.id, claims.sub));
    return row?.avatarPath;
  });

  if (previous) {
    const { error } = await bucket.remove([previous]);
    if (error) {
      reportError(error, { scope: "avatar-cleanup" });
    }
  }
}

/** Used when an account is deleted. The caller must already be authorized. */
export async function removeAllAvatars(userId: string) {
  const bucket = createAdminClient().storage.from(AVATAR_BUCKET);
  const { data, error } = await bucket.list(userId, { limit: 1000 });
  if (error) {
    throw error;
  }
  if (data.length > 0) {
    const removed = await bucket.remove(
      data.map((object) => `${userId}/${object.name}`)
    );
    if (removed.error) {
      throw removed.error;
    }
  }
}

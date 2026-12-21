import "server-only";

import type { JwtPayload } from "@supabase/supabase-js";

import { AVATAR_MAX_BYTES, AVATAR_MAX_MB } from "~/constants/limits";
import { reportError } from "~/lib/error-reporter";
import { ActionError } from "~/server/actions/action-error";
import { withRls } from "~/server/db/client";
import { profilesRepo } from "~/server/db/repositories/profiles";
import { createAdminClient } from "~/server/supabase/admin-client";
import { createSessionClient } from "~/server/supabase/clients";

import { detectImageType } from "./image-type";

export const AVATAR_BUCKET = "avatars";

/** Replace the signed-in user's picture, or remove it when `file` is null. */
export async function setAvatar(claims: JwtPayload, file: File | null) {
  // The user's own client, so the Storage RLS policies apply.
  const bucket = (await createSessionClient()).storage.from(AVATAR_BUCKET);
  let path: string | null = null;

  if (file) {
    if (file.size > AVATAR_MAX_BYTES) {
      throw new ActionError(`Choose an image of ${AVATAR_MAX_MB} MB or less.`);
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

  let previous: string | null | undefined;
  try {
    previous = await withRls(claims, async (tx) => {
      const old = await profilesRepo.lockAvatarPath(tx, claims.sub);
      await profilesRepo.setAvatarPath(tx, claims.sub, path);
      return old;
    });
  } catch (dbError) {
    // The new file is not referenced by anything: do not leave it behind.
    if (path) {
      const { error } = await bucket.remove([path]);
      if (error) {
        reportError(error, { scope: "avatar-orphan-cleanup" });
      }
    }
    throw dbError;
  }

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

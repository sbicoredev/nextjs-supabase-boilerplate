import type { AuthUser } from "~/domain/auth";
import { avatarSrc } from "~/lib/avatar";
import type { profiles } from "~/server/db/schema";

export function toAuthUser(profile: typeof profiles.$inferSelect): AuthUser {
  return {
    id: profile.id,
    name: profile.name,
    email: profile.email,
    image: avatarSrc(profile),
    role: profile.role,
    banned: Boolean(profile.bannedUntil && profile.bannedUntil > new Date()),
  };
}

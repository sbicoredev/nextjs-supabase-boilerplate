import { avatarSrc } from "~/lib/avatar";

import type { AuthUser } from "../types";
import type { profiles } from "./db-schema";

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

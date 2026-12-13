/** Uploaded pictures are private and served by /api/avatars, which checks access. */
export function avatarSrc(profile: {
  avatarPath: string | null;
  avatarUrl: string | null;
}): string | null {
  return profile.avatarPath
    ? `/api/avatars/${profile.avatarPath}`
    : profile.avatarUrl;
}

/**
 * Limits that more than one place has to agree on. Values that live outside
 * TypeScript (SQL, supabase/config.jsonc, next.config.ts) are checked against
 * these in src/shared/lib/supabase-config.test.ts, so they cannot drift.
 */

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_MAX_MB = AVATAR_MAX_BYTES / (1024 * 1024);

export const NAME_LENGTH = { min: 2, max: 30 } as const;

/** Rules for CHOOSING a password. Signing in accepts anything up to the input cap. */
export const PASSWORD_LENGTH = { min: 8, max: 64 } as const;
/** Cap for password fields that only check an existing password. */
export const PASSWORD_INPUT_MAX = 128;

/** Must match `auth.email.otp_length` in supabase/config.jsonc. */
export const OTP_LENGTH = 6;

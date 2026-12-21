import "server-only";

import { rateLimitOrThrow, resetRateLimit } from "./enforce";

const normalize = (email: string) => email.trim().toLowerCase();

/**
 * Supabase limits code checks per IP, not per account. This caps guesses
 * against one address, however many IPs they come from: a short burst limit
 * and a daily cap (a 6 digit code is only a million values). Call it BEFORE
 * checking a code, and call `clearOtpAttempts` once a code was accepted.
 *
 * Trade-off: anyone can use up an address's attempts and so block its owner
 * from code flows until the window passes. Attempts are not tied to a session,
 * so there is no way to tell the owner from the attacker.
 */
export async function limitOtpAttempts(email: string) {
  const key = normalize(email);
  // Burst first; the daily counter only sees attempts the burst limit let by.
  await rateLimitOrThrow("otp", key);
  await rateLimitOrThrow("otpDaily", key);
}

/** A correct code proves the owner is here: start counting from zero again. */
export async function clearOtpAttempts(email: string) {
  await resetRateLimit(["otp", "otpDaily"], normalize(email));
}

import "server-only";

import { ErrorMessage } from "~/constants/error-message";
import { serverEnv } from "~/env/server";
import { ActionError } from "~/server/actions/action-error";

import { checkRateLimit } from "./check";
import { getOtpDailyRateLimit, getOtpRateLimit } from "./policies";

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
  if (!serverEnv.RATE_LIMIT_ENABLED) {
    return;
  }
  const identifier = normalize(email);
  // Burst first; the daily counter only sees attempts the burst limit let by.
  const burst = await checkRateLimit(getOtpRateLimit(), identifier);
  if (!burst.ok) {
    throw new ActionError(ErrorMessage.rateLimit.tooManyRequest);
  }
  const daily = await checkRateLimit(getOtpDailyRateLimit(), identifier);
  if (!daily.ok) {
    throw new ActionError(ErrorMessage.rateLimit.tooManyRequest);
  }
}

/** A correct code proves the owner is here: start counting from zero again. */
export async function clearOtpAttempts(email: string) {
  if (!serverEnv.RATE_LIMIT_ENABLED) {
    return;
  }
  const identifier = normalize(email);
  await Promise.allSettled([
    getOtpRateLimit().resetUsedTokens(identifier),
    getOtpDailyRateLimit().resetUsedTokens(identifier),
  ]);
}

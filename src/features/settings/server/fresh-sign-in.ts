/** How recently an account without a password must have signed in to delete. */
export const FRESH_SIGN_IN_SECONDS = 24 * 60 * 60;

/**
 * Whether the token proves a sign-in within `maxAgeSeconds`. Fails CLOSED: no
 * `amr`, entries without a numeric timestamp, or a timestamp in the future
 * all count as "not fresh". The newest entry wins, whatever the array order.
 */
export function hasFreshSignIn(
  amr: unknown,
  nowSeconds: number,
  maxAgeSeconds = FRESH_SIGN_IN_SECONDS
): boolean {
  if (!Array.isArray(amr)) {
    return false;
  }
  const timestamps = amr
    .map((entry: unknown) =>
      typeof entry === "object" && entry !== null
        ? (entry as { timestamp?: unknown }).timestamp
        : undefined
    )
    .filter(
      (value): value is number =>
        typeof value === "number" && Number.isFinite(value)
    );
  if (timestamps.length === 0) {
    return false;
  }
  const age = nowSeconds - Math.max(...timestamps);
  return age >= -60 && age <= maxAgeSeconds;
}

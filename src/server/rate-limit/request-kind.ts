/**
 * Pure classification of a request for rate limiting (no Next.js or env
 * imports, so it can be unit tested; see request-kind.test.ts).
 *
 * Next.js marks its own background traffic with headers: router prefetches
 * (`next-router-prefetch`, `purpose: prefetch`) and Server Action calls
 * (`next-action`). A browser sends many of these per page view, so counting
 * them in the page limit would block normal use. But a client can send any
 * header it likes, so they must not be EXEMPT either: that would let anyone
 * skip the limit by adding one. They are counted in a separate, higher bucket
 * instead.
 */
export type RequestKind = "page" | "background";

export function classifyRequest(headers: Pick<Headers, "get" | "has">) {
  if (
    headers.has("next-action") ||
    headers.has("next-router-prefetch") ||
    headers.get("purpose")?.toLowerCase() === "prefetch" ||
    headers.get("sec-purpose")?.toLowerCase().startsWith("prefetch")
  ) {
    return "background" satisfies RequestKind;
  }
  return "page" satisfies RequestKind;
}

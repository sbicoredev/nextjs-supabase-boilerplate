// Matches candidates that decode to a protocol-relative or backslash
// payload some browsers still treat as protocol-relative.
const PROTOCOL_RELATIVE_PATTERN = /^\/\s*\\|^\/\/|^\/\s*\//u;
// Matches any other URL scheme (e.g. "javascript:", "data:").
const URL_SCHEME_PATTERN = /^[a-z]+:/iu;
// Stands in for the app's origin when resolving a candidate. Never requested.
const PLACEHOLDER_ORIGIN = "http://redirect.invalid";

/**
 * Whether the path is still on this site once a URL parser has resolved it.
 * Dot segments are removed first, so "/.//evil.example" turns into
 * "//evil.example", which the router then follows to another host.
 */
function staysOnSite(path: string): boolean {
  try {
    const { origin, pathname } = new URL(path, PLACEHOLDER_ORIGIN);
    return origin === PLACEHOLDER_ORIGIN && !pathname.startsWith("//");
  } catch {
    return false;
  }
}

/**
 * Whether a value is a relative path that stays on this site. Takes `unknown`
 * because callers check stored data as well as query strings.
 */
export function isSafeRedirectPath(candidate: unknown): boolean {
  if (typeof candidate !== "string" || !candidate) {
    return false;
  }

  // Must start with a single "/" — rejects absolute URLs
  // ("https://evil.com"), protocol-relative URLs ("//evil.com"), and
  // scheme-relative payloads ("/\evil.com", "/%09/evil.com" after
  // decoding) that some browsers still treat as protocol-relative.
  if (!candidate.startsWith("/") || candidate.startsWith("//")) {
    return false;
  }

  if (candidate.trim() !== candidate) {
    return false;
  }

  // Reject anything that decodes to a protocol-relative or absolute URL,
  // e.g. "/%2F%2Fevil.com" or "/\t/evil.com".
  let decoded: string;
  try {
    decoded = decodeURIComponent(candidate);
  } catch {
    return false;
  }
  if (
    PROTOCOL_RELATIVE_PATTERN.test(decoded) ||
    URL_SCHEME_PATTERN.test(decoded) ||
    !staysOnSite(candidate) ||
    !staysOnSite(decoded)
  ) {
    return false;
  }

  return true;
}

/**
 * Validates a user-supplied redirect target (e.g. `?redirectTo=`) before
 * it's ever passed to `redirect()`.
 *
 * Without this check, a value like `redirectTo=https://evil.example.com`
 * or `redirectTo=//evil.example.com` would be accepted and, after a
 * legitimate sign-in, silently send the user off-site — a classic open
 * redirect used in phishing. Only same-origin, relative paths are allowed.
 *
 * Use this on every user-supplied redirect target (query params, form
 * fields) before calling `redirect()` in a Server Action or Route Handler.
 */
export function getSafeRedirectPath(
  candidate: string | null | undefined,
  fallback: string
): string {
  return candidate && isSafeRedirectPath(candidate) ? candidate : fallback;
}

/**
 * GET a JSON endpoint of this app. Throws on a non-2xx answer, so TanStack
 * Query treats it as a failed query and retries or reports it.
 */
export async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(
      response.status === 429
        ? "Too many requests. Please try again shortly."
        : `Request failed (${response.status}).`
    );
  }
  return (await response.json()) as T;
}

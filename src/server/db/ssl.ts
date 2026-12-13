import type { PoolConfig } from "pg";

const LOCAL_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "[::1]",
  "host.docker.internal",
]);

/**
 * node-postgres connects in PLAINTEXT unless told otherwise, so TLS is decided
 * here: verified for every remote host, unless explicitly disabled.
 */
export function resolveDbConfig(
  url: string,
  options: { mode?: "verify" | "disable"; ca?: string }
): PoolConfig {
  const parsed = new URL(url);
  const mode =
    options.mode ?? (LOCAL_HOSTS.has(parsed.hostname) ? "disable" : "verify");
  // `sslmode` in the URL would override the object below.
  parsed.searchParams.delete("sslmode");
  return {
    connectionString: parsed.toString(),
    ssl:
      mode === "disable"
        ? false
        : { rejectUnauthorized: true, ...(options.ca && { ca: options.ca }) },
  };
}

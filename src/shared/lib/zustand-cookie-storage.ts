import type { StateStorage } from "zustand/middleware";

type CookieOptions = Omit<CookieInit, "name" | "value" | "expires"> & {
  /** A function is re-evaluated on every write (sliding expiry). */
  expires?: number | (() => number);
};

const hasCookieStore = () => typeof cookieStore !== "undefined";

const resolve = (options: CookieOptions) => ({
  ...options,
  expires:
    typeof options.expires === "function" ? options.expires() : options.expires,
});

function readDocumentCookie(name: string): string | null {
  for (const part of document.cookie.split("; ")) {
    const [key, ...rest] = part.split("=");
    if (key === name) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

function writeDocumentCookie(name: string, value: string, opts: CookieOptions) {
  const { expires, sameSite, path = "/" } = resolve(opts);
  const parts = [`${name}=${encodeURIComponent(value)}`, `path=${path}`];
  if (sameSite) {
    parts.push(`samesite=${sameSite}`);
  }
  if (expires !== undefined) {
    parts.push(`expires=${new Date(expires).toUTCString()}`);
  }
  // biome-ignore lint/suspicious/noDocumentCookie: fallback when the Cookie Store API is missing.
  document.cookie = parts.join("; ");
}

/** Cookie-backed zustand storage. Uses the Cookie Store API where it exists. */
export const createCookieStorage = (options: CookieOptions): StateStorage => ({
  getItem: async (name: string) => {
    if (!hasCookieStore()) {
      return readDocumentCookie(name);
    }
    const value = await cookieStore.get(name);
    return value?.value || null;
  },
  setItem: async (name: string, value: string) => {
    if (!hasCookieStore()) {
      writeDocumentCookie(name, value, options);
      return;
    }
    await cookieStore.set({ name, value, ...resolve(options) });
  },
  removeItem: async (name: string) => {
    if (!hasCookieStore()) {
      writeDocumentCookie(name, "", { ...options, expires: 0 });
      return;
    }
    await cookieStore.delete(name);
  },
});

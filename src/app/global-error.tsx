"use client";

import { useEffect } from "react";

import { reportError } from "~/lib/error-reporter";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // This is the one boundary guaranteed to catch errors that escaped every
  // other error.tsx in the tree, so it must report.
  useEffect(() => {
    reportError(error, { boundary: "global", digest: error.digest });
  }, [error]);

  // Replaces the root layout, so it has to bring its own <html>/<body> and
  // can't rely on the app's CSS. Inline styles keep it readable anywhere.
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          display: "flex",
          minHeight: "100vh",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          margin: 0,
          padding: "1rem",
        }}
      >
        <div>
          <h2>Something went wrong</h2>
          <p>An unexpected error occurred. Please try again.</p>
          {/* Never show error.message: it can leak internals. The digest
              lets support correlate the user's report with server logs. */}
          {error.digest ? (
            <p style={{ color: "#6b7280", fontSize: "0.8rem" }}>
              Error ID: {error.digest}
            </p>
          ) : null}
          <button onClick={reset} type="button">
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}

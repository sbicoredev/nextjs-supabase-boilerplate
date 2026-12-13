"use client";

import { AlertTriangleIcon, RefreshCcwIcon } from "lucide-react";
import { useEffect } from "react";

import { reportError } from "~/lib/error-reporter";

interface DashboardErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function DashboardError({ error, reset }: DashboardErrorProps) {
  useEffect(() => {
    reportError(error, { boundary: "dashboard", digest: error.digest });
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="flex max-w-md flex-col items-center gap-4 text-center">
        <AlertTriangleIcon className="size-10 text-destructive" />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-foreground">
            Something went wrong
          </h2>
          <p className="text-sm text-muted-foreground">
            An unexpected error occurred while loading the dashboard. Please try
            again.
          </p>
        </div>
        {error.digest ? (
          <p className="text-xs text-muted-foreground/60">
            Error ID: {error.digest}
          </p>
        ) : null}
        <button
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          onClick={reset}
          type="button"
        >
          <RefreshCcwIcon className="size-4" />
          Try again
        </button>
      </div>
    </div>
  );
}

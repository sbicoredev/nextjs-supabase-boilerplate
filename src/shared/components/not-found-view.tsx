import Link from "next/link";

/** The 404 body, shared by `app/not-found.tsx` and `app/global-not-found.tsx`. */
export function NotFoundView() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 px-4 text-center">
      <div className="space-y-2">
        <h1 className="text-6xl font-bold tracking-tight text-foreground">
          404
        </h1>
        <p className="text-lg text-muted-foreground">
          The page you are looking for does not exist or has been moved.
        </p>
      </div>
      <Link
        className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
        href="/"
      >
        Go back home
      </Link>
    </div>
  );
}

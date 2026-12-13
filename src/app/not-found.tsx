import { NotFoundView } from "~/components/not-found-view";

/**
 * Rendered for `notFound()` thrown inside a segment. Unmatched URLs are
 * handled by `global-not-found.tsx`, which supplies its own <html>/<body>
 * (this app has no single root layout that does).
 */
export default function NotFound() {
  return <NotFoundView />;
}

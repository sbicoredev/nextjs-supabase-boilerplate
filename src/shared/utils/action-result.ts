/**
 * next-safe-action reports failures as data (`serverError`, `validationErrors`)
 * instead of throwing, so a mutation's `onSuccess` also runs for a failed
 * action. These helpers are the one place that knows the result shape.
 */
export type ActionResult<TData = unknown> =
  | {
      data?: TData;
      serverError?: string;
      validationErrors?: unknown;
    }
  | undefined;

export const INVALID_INPUT_MESSAGE = "Invalid input.";

export function actionFailed(result: ActionResult): boolean {
  return Boolean(result?.serverError || result?.validationErrors);
}

/** A message fit to show a user, or undefined when the action succeeded. */
export function actionErrorMessage(result: ActionResult): string | undefined {
  if (result?.serverError) {
    return result.serverError;
  }
  return result?.validationErrors ? INVALID_INPUT_MESSAGE : undefined;
}

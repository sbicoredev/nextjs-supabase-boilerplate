import { AlertTriangleIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";

/** The red banner shown above a form when a request failed. */
export function FormErrorAlert({
  message,
  title = "Request Error",
}: {
  message: string;
  title?: string;
}) {
  return (
    <Alert className="border border-destructive/20 bg-destructive/10">
      <AlertTriangleIcon />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

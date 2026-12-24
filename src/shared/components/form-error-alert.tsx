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
    <Alert className="border border-red-500/20 bg-red-500/10">
      <AlertTriangleIcon />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

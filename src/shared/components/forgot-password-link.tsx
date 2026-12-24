import Link from "next/link";

import { Button } from "~/components/ui/button";
import { AUTH_ROUTES } from "~/constants/auth";

/** The "Forgot your password?" link that sits beside a password label. */
export function ForgotPasswordLink() {
  return (
    <Button
      className="ms-auto h-4 p-0"
      nativeButton={false}
      render={<Link href={AUTH_ROUTES.forgotPassword} />}
      type="button"
      variant="link"
    >
      Forgot your password?
    </Button>
  );
}

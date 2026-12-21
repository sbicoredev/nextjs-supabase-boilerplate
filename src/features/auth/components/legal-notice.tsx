import Link from "next/link";

import { FieldDescription } from "~/components/ui/field";
import { siteConfig } from "~/configs/site-config";

/**
 * "By continuing you agree to the Terms and Privacy Policy". Renders only the
 * links you have set in `siteConfig.legal`, and nothing at all when there are
 * none, so a fresh fork never shows a link that goes nowhere.
 */
export function LegalNotice() {
  const { termsUrl, privacyUrl } = siteConfig.legal;
  if (!(termsUrl || privacyUrl)) {
    return null;
  }
  return (
    <FieldDescription className="px-6 text-center">
      By clicking continue, you agree to our{" "}
      {termsUrl ? <Link href={termsUrl}>Terms of Service</Link> : null}
      {termsUrl && privacyUrl ? " and " : null}
      {privacyUrl ? <Link href={privacyUrl}>Privacy Policy</Link> : null}.
    </FieldDescription>
  );
}

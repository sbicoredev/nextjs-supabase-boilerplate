import Image from "next/image";

/**
 * Decorative panel beside the auth forms. Replace `/assets/auth-side.svg`
 * with your own artwork. `alt=""` because it carries no information.
 */
export function AuthSideImage() {
  return (
    <div aria-hidden="true" className="relative hidden bg-muted md:block">
      <Image
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
        height={500}
        src="/assets/auth-side.svg"
        width={500}
      />
    </div>
  );
}

import { cn } from "cn";
import Image from "next/image";

export const Logo = ({ className }: { className?: string }) => (
  <Image
    alt="Logo"
    className={cn("size-10", className)}
    height={100}
    src="/icon.svg"
    width={100}
  />
);

import { BellIcon, LockIcon, WrenchIcon } from "lucide-react";
import type { Metadata } from "next";

import { Container } from "~/components/container";
import { SettingsNav } from "~/features/settings";

const settingsNavItem = [
  {
    title: "Account",
    href: "/dashboard/settings/account",
    icon: <WrenchIcon size={18} />,
  },
  {
    title: "Security",
    href: "/dashboard/settings/security",
    icon: <LockIcon size={18} />,
  },
  {
    title: "Notifications",
    href: "/dashboard/settings/notification",
    icon: <BellIcon size={18} />,
  },
];

export const metadata: Metadata = {
  title: "Settings",
};

type Props = {
  children: React.ReactNode;
};

export default async function SettingsLayout({ children }: Props) {
  return (
    <Container className="flex max-w-6xl grow flex-col overflow-hidden">
      <div className="mb-4 space-y-1">
        <h2 className="text-2xl font-bold tracking-tight">Settings</h2>
        <p className="text-muted-foreground">
          Manage your account settings and set e-mail preferences.
        </p>
      </div>
      <div className="flex flex-col space-y-8 lg:flex-row lg:space-y-0 lg:space-x-8">
        <aside className="lg:w-1/5">
          <SettingsNav items={settingsNavItem} />
        </aside>
        <div className="flex-1 lg:max-w-2xl">{children}</div>
      </div>
    </Container>
  );
}

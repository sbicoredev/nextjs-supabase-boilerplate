import type { Metadata } from "next";

import { NotificationSettings } from "~/features/notification";
import { getPreferences } from "~/features/notification/server/notification-service";
import { requireSession } from "~/server/auth/guards";

export const metadata: Metadata = {
  title: "Notification",
};

export default async function NotificationSettingsPage() {
  const { claims } = await requireSession();
  const preferences = await getPreferences(claims);

  return (
    <div className="faded-bottom h-full w-full overflow-y-auto scroll-smooth pe-4 pb-12">
      <div className="-mx-1 px-1.5 lg:max-w-xl">
        <NotificationSettings defaultValues={preferences} />
      </div>
    </div>
  );
}

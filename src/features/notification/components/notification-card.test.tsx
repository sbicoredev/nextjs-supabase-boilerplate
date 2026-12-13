import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NotificationCard } from "./notification-card";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("../hooks/use-notifications", () => ({
  useDeleteNotification: () => ({ mutate: vi.fn(), isPending: false }),
  useMarkNotificationRead: () => ({ mutate: vi.fn() }),
}));

const action = (label: string, href: string) => ({ id: label, label, href });

describe("NotificationCard links", () => {
  it("only offers links that stay on this site", () => {
    render(
      <NotificationCard
        actions={[
          action("Settings", "/dashboard/settings"),
          action("Absolute", "https://evil.example/x"),
          action("Protocol relative", "//evil.example/x"),
          action("Dot segment", "/.//evil.example"),
          action("Script", "javascript:alert(1)"),
        ]}
        body="Body"
        id="n1"
        status="read"
        title="Title"
      />
    );

    for (const name of [
      "Absolute",
      "Protocol relative",
      "Dot segment",
      "Script",
    ]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(push).toHaveBeenCalledExactlyOnceWith("/dashboard/settings");
  });
});

"use client";

import { ChevronsUpDownIcon } from "lucide-react";

import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "~/components/ui/sidebar";
import { UserAvatar } from "~/components/user-avatar";
import type { AuthUser } from "~/domain/auth";

import { UserMenu } from "./user-menu";

export const NavUser = ({ user }: { user: AuthUser }) => {
  const { isMobile } = useSidebar();

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <UserMenu
          menuSide={isMobile ? "bottom" : "right"}
          trigger={
            <SidebarMenuButton
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              size="lg"
            >
              <UserAvatar alt={user.name} src={user.image} />
              <div className="grid flex-1 justify-start text-left text-sm leading-tight">
                <span className="truncate font-medium">{user.name}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {user.email}
                </span>
              </div>
              <ChevronsUpDownIcon className="size-4" />
            </SidebarMenuButton>
          }
          user={user}
        />
      </SidebarMenuItem>
    </SidebarMenu>
  );
};

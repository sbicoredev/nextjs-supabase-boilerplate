"use client";

import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "~/components/ui/collapsible";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "~/components/ui/sidebar";
import { dashboardNav } from "~/configs/dashboard-config";
import { useAuth } from "~/contexts/auth-context";
import { hasProperty } from "~/utils/helpers";

export const NavMain = () => {
  const pathname = usePathname();
  const { user } = useAuth();
  const isAdmin = user.role === "admin";

  return (
    <>
      {dashboardNav.map((group) => (
        <SidebarGroup key={group.label}>
          <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
          <SidebarMenu>
            {group.items
              .filter(
                (item) => isAdmin || !("adminOnly" in item && item.adminOnly)
              )
              .map((item) =>
                hasProperty(item, "url") ? (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      isActive={item.url === pathname}
                      render={<Link href={item.url} />}
                      tooltip={item.title}
                    >
                      {!!item.icon && <item.icon />}
                      <span>{item.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ) : (
                  <Collapsible
                    className="group/collapsible"
                    defaultOpen={pathname.startsWith(item.parentUrl)}
                    key={item.title}
                    render={<SidebarMenuItem />}
                  >
                    <CollapsibleTrigger
                      render={<SidebarMenuButton tooltip={item.title} />}
                    >
                      {!!item.icon && <item.icon />}
                      <span>{item.title}</span>
                      <ChevronRightIcon className="ms-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarMenuSub>
                        {item.items.map((subItem) => (
                          <SidebarMenuSubItem key={subItem.title}>
                            <SidebarMenuSubButton
                              isActive={subItem.url === pathname}
                              render={<Link href={subItem.url} />}
                            >
                              <span>{subItem.title}</span>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                      </SidebarMenuSub>
                    </CollapsibleContent>
                  </Collapsible>
                )
              )}
          </SidebarMenu>
        </SidebarGroup>
      ))}
    </>
  );
};

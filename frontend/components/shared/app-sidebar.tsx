"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Loader2, LogOut } from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { UserAvatar } from "@/components/shared/user-avatar";
import type { Profile } from "@/lib/types/auth";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Match the href exactly — only a section's index route needs this. */
  exact?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

interface AppSidebarProps {
  /** Where the brand mark links to, i.e. the section's index route. */
  homeHref: string;
  /** Sub-label under the product name — the signed-in role. */
  roleLabel: string;
  brandIcon: LucideIcon;
  groups: NavGroup[];
  profile: Profile;
}

/**
 * The application sidebar, shared by every role's console.
 *
 * Admin and Teacher differ only in their nav items and brand label, so the
 * structure, active-state logic, collapse behaviour, mobile sheet handling and
 * footer live here once. A new role is a configuration, not another sidebar.
 */
export function AppSidebar({
  homeHref,
  roleLabel,
  brandIcon: BrandIcon,
  groups,
  profile,
}: AppSidebarProps) {
  const pathname = usePathname();
  const { setOpenMobile, isMobile } = useSidebar();

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  // On mobile the sidebar is a sheet — close it once navigation starts, or it
  // stays open on top of the page the user just asked for.
  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip={`ProctorAI ${roleLabel}`}
              render={<Link href={homeHref} onClick={closeOnMobile} />}
            >
              <span className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <BrandIcon className="size-4" strokeWidth={2} aria-hidden />
              </span>
              <span className="grid flex-1 text-left leading-tight">
                <span className="truncate font-semibold">ProctorAI</span>
                <span className="truncate text-xs text-muted-foreground">{roleLabel}</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const active = isActive(item.href, item.exact);
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        isActive={active}
                        tooltip={item.label}
                        // Comfortable touch height in the mobile sheet, compact on desktop.
                        className="h-11 md:h-8"
                        render={
                          <Link
                            href={item.href}
                            aria-current={active ? "page" : undefined}
                            onClick={closeOnMobile}
                          />
                        }
                      >
                        <item.icon strokeWidth={1.75} aria-hidden />
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip={profile.full_name || profile.email}
              className="cursor-default hover:bg-transparent active:bg-transparent"
              render={<div />}
            >
              <UserAvatar
                name={profile.full_name}
                email={profile.email}
                seed={profile.id}
                className="size-8"
              />
              <span className="grid flex-1 text-left leading-tight">
                <span className="truncate font-medium">{profile.full_name || roleLabel}</span>
                <span className="truncate text-xs text-muted-foreground">{profile.email}</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SignOutMenuButton />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}

/**
 * Mirrors LogoutButton's behaviour, styled as a sidebar row so it lines up
 * with the nav rather than sitting in the top bar as a stray pill.
 */
function SignOutMenuButton() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleLogout() {
    setIsSubmitting(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <SidebarMenuButton
      tooltip="Sign out"
      disabled={isSubmitting}
      onClick={handleLogout}
      className="h-11 md:h-8"
    >
      {isSubmitting ? (
        <Loader2 className="animate-spin" aria-hidden />
      ) : (
        <LogOut strokeWidth={1.75} aria-hidden />
      )}
      <span>Sign out</span>
    </SidebarMenuButton>
  );
}

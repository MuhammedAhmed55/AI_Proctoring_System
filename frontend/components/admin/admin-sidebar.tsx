"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  ClipboardList,
  LayoutDashboard,
  Loader2,
  LogOut,
  Network,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";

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
import { UserAvatar } from "@/components/admin/user-avatar";
import type { Profile } from "@/lib/types/auth";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Match the href exactly — only the dashboard index needs this. */
  exact?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/academic", label: "Academic", icon: Network },
  { href: "/admin/subjects", label: "Subjects", icon: BookOpen },
  { href: "/admin/assignments", label: "Assignments", icon: ClipboardList },
  { href: "/admin/audit-logs", label: "Audit logs", icon: ScrollText },
];

const SYSTEM_ITEMS: NavItem[] = [
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminSidebar({ profile }: { profile: Profile }) {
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
              tooltip="ProctorAI Administrator"
              render={<Link href="/admin" onClick={closeOnMobile} />}
            >
              <span className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <ShieldCheck className="size-4" strokeWidth={2} aria-hidden />
              </span>
              <span className="grid flex-1 text-left leading-tight">
                <span className="truncate font-semibold">ProctorAI</span>
                <span className="truncate text-xs text-muted-foreground">Administrator</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Manage</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV_ITEMS.map((item) => {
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

        <SidebarGroup>
          <SidebarGroupLabel>System</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {SYSTEM_ITEMS.map((item) => {
                const active = isActive(item.href);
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
                <span className="truncate font-medium">
                  {profile.full_name || "Administrator"}
                </span>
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

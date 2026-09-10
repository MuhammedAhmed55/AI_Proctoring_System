"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronsUpDown, Loader2, LogOut } from "lucide-react";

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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  /**
   * Shortcuts for the footer menu — profile, notifications, settings.
   *
   * Passed in rather than derived from `groups`, because "the account items"
   * is a decision each console makes, not something to infer from a group
   * happening to be labelled "Account".
   */
  accountItems?: NavItem[];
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
  accountItems = [],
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
            <UserMenu
              profile={profile}
              roleLabel={roleLabel}
              accountItems={accountItems}
              onNavigate={closeOnMobile}
            />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}

/**
 * The signed-in user, and everything that belongs to them.
 *
 * Previously the footer was an inert identity row with a permanent "Sign out"
 * button nailed underneath it — two rows for one person, and the most
 * destructive action in the console sitting one stray click away at the edge
 * of every page.
 *
 * Now the row itself is the trigger: it opens a menu holding the account
 * shortcuts and sign-out, which is the pattern this sidebar's own dropdowns
 * already use elsewhere. Sign-out is styled as destructive and separated from
 * the links above it.
 */
function UserMenu({
  profile,
  roleLabel,
  accountItems,
  onNavigate,
}: {
  profile: Profile;
  roleLabel: string;
  accountItems: NavItem[];
  onNavigate: () => void;
}) {
  const router = useRouter();
  const { isMobile } = useSidebar();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const name = profile.full_name || roleLabel;

  async function handleLogout() {
    setIsSubmitting(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      // Unchanged from the button this replaces: same endpoint, same
      // destination, same refresh to clear the cached session.
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <SidebarMenuButton
            size="lg"
            aria-label={`Account menu for ${name}`}
            // Deliberately no `tooltip`. SidebarMenuButton wraps its render in
            // a TooltipTrigger when one is set, which swallows this trigger's
            // own handlers and the menu never opens. Nothing is lost: the menu
            // itself repeats the name and email, which is all a tooltip would
            // have said when the sidebar is collapsed to icons.
            className="data-[popup-open]:bg-sidebar-accent data-[popup-open]:text-sidebar-accent-foreground"
          />
        }
      >
        <UserAvatar
          name={profile.full_name}
          email={profile.email}
          seed={profile.id}
          className="size-8"
        />
        <span className="grid flex-1 text-left leading-tight">
          <span className="truncate font-medium">{name}</span>
          <span className="truncate text-xs text-muted-foreground">{profile.email}</span>
        </span>
        <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        // Beside the sidebar on desktop, above the row on mobile where there
        // is no room to the side.
        side={isMobile ? "top" : "right"}
        align="end"
        sideOffset={8}
        // Base UI sizes the popup to the anchor by default; the trigger is
        // a narrow icon when collapsed, so a floor is set instead.
        className="w-auto min-w-60"
      >
        {/* The menu repeats who you are. Collapsed to icons, the trigger shows
            only an avatar, so without this the menu would open with no
            indication of whose account it belongs to. */}
        <div className="flex items-center gap-2 px-2 py-2 text-sm">
          <UserAvatar
            name={profile.full_name}
            email={profile.email}
            seed={profile.id}
            className="size-8"
          />
          <span className="grid min-w-0 flex-1 leading-tight">
            <span className="truncate font-medium">{name}</span>
            <span className="truncate text-xs text-muted-foreground">{profile.email}</span>
          </span>
        </div>

        {accountItems.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {accountItems.map((item) => (
                <DropdownMenuItem
                  key={item.href}
                  onClick={onNavigate}
                  render={<Link href={item.href} />}
                >
                  <item.icon strokeWidth={1.75} aria-hidden />
                  {item.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </>
        )}

        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={isSubmitting}
          // closeOnClick is off so the row can show its spinner: the sign-out
          // request outlives the menu, and a menu that vanishes leaves no sign
          // that anything is happening.
          closeOnClick={false}
          onClick={handleLogout}
        >
          {isSubmitting ? (
            <Loader2 className="animate-spin" aria-hidden />
          ) : (
            <LogOut strokeWidth={1.75} aria-hidden />
          )}
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

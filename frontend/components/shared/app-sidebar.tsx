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
import { cn } from "@/lib/utils";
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

  // The rule between the sidebar and the content is a fraction of the sidebar
  // border token rather than the token itself: enough to read as an edge, not
  // enough to read as a frame around a panel.
  return (
    <Sidebar collapsible="icon" className="border-r-sidebar-border/50">
      {/* Still pinned to the shell header height and centred, rather than
          sized by its contents: collapsed, the sidebar primitive forces
          SidebarMenuButton to size-8, so a content-sized header would shrink
          to 48px and the brand would sit at a different height from the top
          bar's controls. The rule underneath is gone - the brand and the
          search field now sit on one uninterrupted surface. */}
      <SidebarHeader className="h-(--shell-header-height) shrink-0 justify-center px-2 py-0">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip={`ProctorAI ${roleLabel}`}
              render={<Link href={homeHref} onClick={closeOnMobile} />}
            >
              {/* A solid, saturated mark. The previous ghosted badge (15%
                  alpha behind a thin ring) washed out against the sidebar and
                  left the product with no anchor in its own corner. */}
              <span className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-raised">
                <BrandIcon className="size-4" strokeWidth={2} aria-hidden />
              </span>
              <span className="grid flex-1 text-left leading-tight">
                <span
                  className="truncate font-semibold tracking-tight"
                  style={{ fontFamily: "'Space Grotesk', ui-sans-serif, system-ui, sans-serif" }}
                >
                  ProctorAI
                </span>
                {/* Tracked micro-label rather than a plain subtitle — this is
                    what reads as a product lockup instead of a name with
                    something written underneath it. */}
                <span className="truncate text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                  {roleLabel}
                </span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel className="px-2 text-[10px] font-semibold tracking-[0.14em] text-sidebar-foreground/40 uppercase">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const active = isActive(item.href, item.exact);
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        isActive={active}
                        tooltip={item.label}
                        // Comfortable touch height in the mobile sheet,
                        // compact on desktop.
                        //
                        // The active row is an orange-tinted surface with an
                        // inset bar on its leading edge, rather than the
                        // primitive's flat accent block. The bar is what makes
                        // the selection readable at a glance down the column -
                        // a tint alone has to be compared against its
                        // neighbours to be seen.
                        className={cn(
                          "relative h-11 md:h-8",
                          active &&
                            "font-medium data-active:bg-primary/10 data-active:text-foreground " +
                              "before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 " +
                              "before:rounded-full before:bg-primary before:content-['']",
                        )}
                        render={
                          <Link
                            href={item.href}
                            aria-current={active ? "page" : undefined}
                            onClick={closeOnMobile}
                          />
                        }
                      >
                        {/* Icon picks up the brand color on the active row only —
                            the label already gets the active treatment from
                            the sidebar's own styles, so this is one extra,
                            deliberate signal rather than a duplicate one. */}
                        <item.icon
                          strokeWidth={1.5}
                          aria-hidden
                          className={active ? "text-primary" : undefined}
                        />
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

      <SidebarFooter className="border-t border-sidebar-border/50">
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
            //
            // `group` lets the chevron below read this element's own
            // open/closed state without a second wrapper.
            className="group data-[popup-open]:bg-sidebar-accent data-[popup-open]:text-sidebar-accent-foreground"
          />
        }
      >
        <UserAvatar
          name={profile.full_name}
          email={profile.email}
          seed={profile.id}
          className="size-8 ring-1 ring-transparent transition-shadow duration-200 group-data-[popup-open]:ring-2 group-data-[popup-open]:ring-primary/35"
        />
        <span className="grid flex-1 text-left leading-tight">
          <span className="truncate font-medium">{name}</span>
          <span className="truncate text-xs text-muted-foreground">{profile.email}</span>
        </span>
        <ChevronsUpDown
          className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[popup-open]:rotate-180"
          aria-hidden
        />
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
            indication of whose account it belongs to. Set off as a tinted
            block rather than a plain row, so it reads as "you" and not just
            another menu item. */}
        <div className="mx-1 mt-1 flex items-center gap-2 rounded-md bg-sidebar-accent/50 px-2 py-2 text-sm">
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
                  <item.icon strokeWidth={1.5} aria-hidden />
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
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <LogOut className="size-4" strokeWidth={1.5} aria-hidden />
          )}
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
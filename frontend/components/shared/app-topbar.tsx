"use client";

import type { ReactNode } from "react";

import { AppSearch } from "@/components/shared/app-search";
import type { NavGroup } from "@/components/shared/app-sidebar";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ThemeToggle } from "@/components/theme-toggle";

interface AppTopbarProps {
  /** This console's nav groups — the same ones its sidebar renders. */
  groups: NavGroup[];
  /**
   * Console-specific controls, placed before the theme toggle. A slot rather
   * than a list of props, so the shell does not have to know that students
   * have a notification centre and admins do not.
   */
  actions?: ReactNode;
}

/**
 * The console top bar: navigation controls on the left, account-level controls
 * on the right.
 *
 * The sidebar toggle and the search field share one recessed shell, which is
 * what makes the row read as a single instrument rather than three loose
 * controls floating on a border.
 *
 * Its height still comes from --shell-header-height, the same token the
 * sidebar's brand block uses, so the two stay on one line as the sidebar
 * collapses even though neither draws a rule any more.
 *
 * No bottom border: the translucent background and the blur already separate
 * the bar from whatever scrolls beneath it, and a hard rule across the full
 * width was the heaviest line on the page.
 *
 * The breadcrumb that used to sit here is gone. It named the current page for
 * a third time — the sidebar already marks the active row, and every route
 * renders its own <PageHeader> title immediately below this bar.
 */
export function AppTopbar({ groups, actions }: AppTopbarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-(--shell-header-height) shrink-0 items-center gap-3 bg-background/85 px-4 backdrop-blur-lg sm:px-6 lg:px-8">
      <div className="flex h-10 w-full max-w-md min-w-0 items-center gap-1 rounded-xl border border-border/60 bg-muted/40 px-1 transition-[border-color,background-color] duration-(--duration-fast) focus-within:border-primary/40 focus-within:bg-muted/60">
        {/* 32px is right for a mouse and far too small for a thumb, and on
            mobile this is the only route to navigation. The pseudo-element
            extends the hit area to ~48px without disturbing the layout it
            sits in. */}
        <SidebarTrigger className="relative size-8 shrink-0 rounded-lg after:absolute after:-inset-2 after:content-[''] md:after:hidden" />
        {/* self-center, because the Separator primitive sets
            data-vertical:self-stretch. align-self: stretch only stretches an
            item whose cross size is auto - with an explicit h-5 it instead
            behaves like flex-start, so the divider sat against the top of the
            shell rather than in the middle of it. */}
        <Separator
          orientation="vertical"
          className="mx-0.5 h-5 shrink-0 self-center bg-border/70 data-vertical:self-center"
        />
        <AppSearch groups={groups} />
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        {actions}
        <ThemeToggle />
      </div>
    </header>
  );
}

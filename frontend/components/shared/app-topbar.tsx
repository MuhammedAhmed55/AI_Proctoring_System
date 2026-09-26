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
    <header className="sticky top-0 z-30 flex h-(--shell-header-height) shrink-0 items-center gap-2 bg-background/85 px-3 backdrop-blur-lg sm:gap-3 sm:px-4 lg:px-6">
      <div className="flex h-11 min-w-0 flex-1 items-center gap-1 rounded-xl border border-border/60 bg-muted/40 px-1 transition-colors duration-(--duration-fast) focus-within:border-primary/35 focus-within:bg-muted/60 md:h-10">
        {/* 32px is right for a mouse and far too small for a thumb, and on
            mobile this is the only route to navigation. The pseudo-element
            extends the hit area to ~48px without disturbing the layout it
            sits in. */}
        <SidebarTrigger className="relative size-9 shrink-0 rounded-lg after:absolute after:-inset-1.5 after:content-[''] md:size-8 md:after:hidden" />
        <Separator orientation="vertical" className="mx-0.5 h-5 shrink-0 bg-border/70" />
        <AppSearch groups={groups} />
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        {actions}
        <ThemeToggle />
      </div>
    </header>
  );
}

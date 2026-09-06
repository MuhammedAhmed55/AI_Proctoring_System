"use client";

import { usePathname } from "next/navigation";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { ThemeToggle } from "@/components/theme-toggle";

export interface TopbarTitle {
  /** Route prefix; the longest match wins, so nested routes can be labelled. */
  prefix: string;
  title: string;
}

interface AppTopbarProps {
  /** Label for the section's index route, matched exactly. */
  homeHref: string;
  homeTitle: string;
  titles: TopbarTitle[];
  fallback: string;
}

/**
 * Slim top bar: the sidebar toggle, the current section, and the theme control.
 * Identity and sign-out live in the sidebar footer, so this stays out of the
 * way instead of duplicating the navigation.
 */
export function AppTopbar({ homeHref, homeTitle, titles, fallback }: AppTopbarProps) {
  const pathname = usePathname();

  // Longest prefix wins, so /teacher/tests/create beats /teacher/tests.
  const match = titles
    .filter((entry) => pathname.startsWith(entry.prefix))
    .sort((a, b) => b.prefix.length - a.prefix.length)[0];

  const title = pathname === homeHref ? homeTitle : (match?.title ?? fallback);

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border bg-background/85 px-4 backdrop-blur-md sm:px-6">
      {/* 28px is fine with a mouse, but on mobile this is the only way to
          reach navigation — give it a proper touch target. */}
      <SidebarTrigger className="-ml-1 size-11 md:size-7" />
      <Separator orientation="vertical" className="mr-1 h-4" />
      <span className="truncate text-sm font-medium">{title}</span>
      <div className="ml-auto flex items-center gap-1">
        <ThemeToggle />
      </div>
    </header>
  );
}

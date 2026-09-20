"use client";

import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";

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

  const isHome = pathname === homeHref;

  // Longest prefix wins, so /teacher/tests/create beats /teacher/tests.
  const match = titles
    .filter((entry) => pathname.startsWith(entry.prefix))
    .sort((a, b) => b.prefix.length - a.prefix.length)[0];

  const title = isHome ? homeTitle : (match?.title ?? fallback);

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border/60 bg-background/85 px-4 backdrop-blur-lg sm:px-6">
      {/* 28px is fine with a mouse, but on mobile this is the only way to
          reach navigation — give it a proper touch target. Rounded + a
          pressed state so it reads as a real control, not a bare icon. */}
      <SidebarTrigger className="-ml-1 size-11 rounded-lg transition-all duration-150 hover:bg-muted active:scale-95 focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background md:size-7" />
      <Separator orientation="vertical" className="mr-1 h-4 bg-border/70" />

      {/* Section context, not just the current page — the home label stays
          visible as a muted crumb so a deep route doesn't lose the section
          it belongs to. Keyed on pathname so it fades in fresh on navigation
          instead of just snapping to the new label. */}
      <div key={pathname} className="flex min-w-0 items-center gap-1.5 text-sm animate-in fade-in duration-200">
        {!isHome && (
          <>
            <span className="truncate text-muted-foreground">{homeTitle}</span>
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/50" aria-hidden />
          </>
        )}
        <span className="truncate font-medium tracking-tight text-foreground/90">{title}</span>
      </div>

      <div className="ml-auto flex items-center gap-1 rounded-full border border-border/60 bg-muted/30 p-1 focus-within:ring-2 focus-within:ring-primary/40 focus-within:ring-offset-2 focus-within:ring-offset-background">
        <ThemeToggle />
      </div>
    </header>
  );
}
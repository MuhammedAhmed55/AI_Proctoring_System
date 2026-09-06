"use client";

import { usePathname } from "next/navigation";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { ThemeToggle } from "@/components/theme-toggle";

const TITLES: [pattern: string, title: string][] = [
  ["/admin/users", "Users"],
  ["/admin/academic", "Academic"],
  ["/admin/subjects", "Subjects"],
  ["/admin/assignments", "Assignments"],
  ["/admin/audit-logs", "Audit logs"],
  ["/admin/settings", "Settings"],
];

function titleFor(pathname: string) {
  if (pathname === "/admin") return "Dashboard";
  const match = TITLES.find(([pattern]) => pathname.startsWith(pattern));
  return match ? match[1] : "Admin";
}

/**
 * Slim top bar: the sidebar toggle, the current section, and the theme control.
 * Identity and sign-out live in the sidebar footer, so this stays out of the
 * way instead of duplicating the navigation.
 */
export function AdminTopbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/85 px-4 backdrop-blur-md sm:px-6">
      {/* 28px is fine with a mouse, but on mobile this is the only way to
          reach navigation — give it a proper touch target. */}
      <SidebarTrigger className="-ml-1 size-11 md:size-7" />
      <Separator orientation="vertical" className="mr-1 h-4" />
      <span className="truncate text-sm font-medium">{titleFor(pathname)}</span>
      <div className="ml-auto flex items-center gap-1">
        <ThemeToggle />
      </div>
    </header>
  );
}

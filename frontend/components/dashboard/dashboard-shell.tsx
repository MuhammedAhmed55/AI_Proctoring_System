import Link from "next/link";
import { ShieldCheck } from "lucide-react";

import { LogoutButton } from "@/components/auth/logout-button";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Role } from "@/lib/types/auth";

const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Administrator",
  TEACHER: "Teacher",
  STUDENT: "Student",
};

interface DashboardShellProps {
  role: Role;
  email: string;
  fullName: string | null;
  title: string;
  description: string;
  children: React.ReactNode;
}

export function DashboardShell({
  role,
  email,
  fullName,
  title,
  description,
  children,
}: DashboardShellProps) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2 font-bold">
              <ShieldCheck className="size-5 text-primary" />
              <span>ProctorAI</span>
            </Link>
            <span className="hidden h-5 w-px bg-border sm:block" />
            <span className="hidden rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary sm:block">
              {ROLE_LABEL[role]}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden max-w-[16rem] truncate text-sm text-muted-foreground md:block">
              {fullName || email}
            </span>
            <ThemeToggle />
            <LogoutButton variant="outline" size="sm" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8 sm:py-12">
        <div className="flex flex-col gap-2 pb-8">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
          <p className="text-muted-foreground text-pretty">{description}</p>
        </div>
        {children}
      </main>
    </div>
  );
}

/**
 * Placeholder shown until each role's real modules are built. Deliberately
 * states what's coming rather than faking widgets or metrics.
 */
export function PlaceholderPanel({ label, note }: { label: string; note: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/40 px-6 py-20 text-center">
      <p className="text-lg font-semibold">{label}</p>
      <p className="max-w-sm text-sm text-muted-foreground text-pretty">{note}</p>
    </div>
  );
}

import Link from "next/link";
import { ShieldCheck } from "lucide-react";

import { AdminNav } from "@/components/admin/admin-nav";
import { LogoutButton } from "@/components/auth/logout-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireRole } from "@/lib/services/session.service";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Page-level gate. proxy.ts redirects too, and RLS is the final authority —
  // this is the middle layer, so a matcher change can't silently expose admin.
  const profile = await requireRole("ADMIN");

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="flex items-center gap-2 font-bold">
              <ShieldCheck className="size-5 text-primary" />
              <span>ProctorAI</span>
            </Link>
            <span className="hidden h-5 w-px bg-border sm:block" />
            <span className="hidden rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary sm:block">
              Administrator
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden max-w-[16rem] truncate text-sm text-muted-foreground md:block">
              {profile.full_name || profile.email}
            </span>
            <ThemeToggle />
            <LogoutButton variant="outline" size="sm" />
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-8 px-5 py-8 sm:px-8">
        <aside className="hidden w-56 shrink-0 lg:block">
          <div className="sticky top-24">
            <AdminNav />
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          {/* Horizontal nav below the lg breakpoint, where the sidebar hides. */}
          <div className="mb-6 -mx-1 overflow-x-auto px-1 lg:hidden">
            <AdminNav orientation="horizontal" />
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

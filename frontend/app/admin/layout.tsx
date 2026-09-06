import { cookies } from "next/headers";

import { AdminPreferences } from "@/components/admin/admin-preferences";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { AdminTopbar } from "@/components/admin/admin-topbar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { requireRole } from "@/lib/services/session.service";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Page-level gate. proxy.ts redirects too, and RLS is the final authority —
  // this is the middle layer, so a matcher change can't silently expose admin.
  const profile = await requireRole("ADMIN");

  // Read the sidebar's persisted state on the server so the first paint matches
  // the user's last choice — otherwise an expanded sidebar snaps shut on hydration.
  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get("sidebar_state")?.value !== "false";

  return (
    <AdminPreferences>
      <TooltipProvider>
        <SidebarProvider defaultOpen={defaultOpen}>
          <AdminSidebar profile={profile} />
          <SidebarInset className="min-w-0">
            <AdminTopbar />
            <div className="flex flex-1 flex-col gap-6 p-4 sm:p-6 lg:p-8">{children}</div>
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    </AdminPreferences>
  );
}

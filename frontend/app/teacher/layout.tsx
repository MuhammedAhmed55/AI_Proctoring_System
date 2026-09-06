import { cookies } from "next/headers";

import { UiPreferences } from "@/components/shared/ui-preferences";
import { TeacherSidebar } from "@/components/teacher/teacher-sidebar";
import { TeacherTopbar } from "@/components/teacher/teacher-topbar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { requireRole } from "@/lib/services/session.service";

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  // Page-level gate. proxy.ts redirects too, and RLS is the final authority —
  // this is the middle layer, so a matcher change can't silently expose the
  // teacher console to another role.
  const profile = await requireRole("TEACHER");

  // Read the sidebar's persisted state on the server so the first paint matches
  // the user's last choice — otherwise an expanded sidebar snaps shut on hydration.
  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get("sidebar_state")?.value !== "false";

  return (
    <UiPreferences>
      <TooltipProvider>
        <SidebarProvider defaultOpen={defaultOpen}>
          <TeacherSidebar profile={profile} />
          <SidebarInset className="min-w-0">
            <TeacherTopbar />
            <div className="flex flex-1 flex-col gap-6 p-4 sm:p-6 lg:p-8">{children}</div>
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    </UiPreferences>
  );
}

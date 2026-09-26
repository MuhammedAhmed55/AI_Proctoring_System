import { cookies } from "next/headers";

import { UiPreferences } from "@/components/shared/ui-preferences";
import { StudentSidebar } from "@/components/student/student-sidebar";
import { StudentTopbar } from "@/components/student/student-topbar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { createClient } from "@/lib/supabase/server";
import { studentService } from "@/lib/services/student.service";
import { TooltipProvider } from "@/components/ui/tooltip";
import { requireRole } from "@/lib/services/session.service";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  // Page-level gate. proxy.ts redirects too, and RLS is the final authority —
  // this is the middle layer, so a matcher change can't silently expose the
  // student console to another role.
  const profile = await requireRole("STUDENT");

  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get("sidebar_state")?.value !== "false";

  // Read here rather than in the topbar so the bell and its panel are correct
  // on the first paint. The count is head-only and separate from the window of
  // rows, so the badge stays right even when more is unread than the panel
  // shows. Both are RLS-scoped to the signed-in student.
  const supabase = await createClient();
  const [notifications, unread] = await Promise.all([
    studentService.listRecentNotifications(supabase),
    studentService.countUnreadNotifications(supabase),
  ]);

  return (
    <UiPreferences>
      <TooltipProvider>
        <SidebarProvider defaultOpen={defaultOpen}>
          <StudentSidebar profile={profile} />
          <SidebarInset className="min-w-0">
            <StudentTopbar notifications={notifications} unread={unread} />
            <div className="flex flex-1 flex-col gap-6 p-4 sm:p-6 lg:p-8">{children}</div>
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    </UiPreferences>
  );
}

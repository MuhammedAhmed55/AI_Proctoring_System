import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { NotificationsList } from "@/components/student/notifications-list";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { studentService } from "@/lib/services/student.service";

export const metadata: Metadata = { title: "Notifications — ProctorAI Student" };

export default async function StudentNotificationsPage() {
  await requireRole("STUDENT");
  const supabase = await createClient();

  // RLS scopes this to recipient_id = auth.uid(); no filtering happens here.
  const notifications = await studentService.listNotifications(supabase);

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Published tests and released results, newest first."
      />
      <NotificationsList notifications={notifications} />
    </>
  );
}

"use client";

import { AppTopbar } from "@/components/shared/app-topbar";
import { NotificationMenu } from "@/components/student/notification-menu";
import { STUDENT_NAV } from "@/components/student/student-sidebar";
import type { StudentNotification } from "@/lib/types/student";

interface StudentTopbarProps {
  /** The most recent notifications, read on the server in the layout. */
  notifications: StudentNotification[];
  /** Unread across the whole table, which may exceed what the panel shows. */
  unread: number;
}

export function StudentTopbar({ notifications, unread }: StudentTopbarProps) {
  return (
    <AppTopbar
      groups={STUDENT_NAV}
      actions={
        <NotificationMenu
          notifications={notifications}
          unread={unread}
          viewAllHref="/student/notifications"
        />
      }
    />
  );
}

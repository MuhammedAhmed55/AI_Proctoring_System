"use client";

import { AppTopbar } from "@/components/shared/app-topbar";
import { TEACHER_NAV } from "@/components/teacher/teacher-sidebar";

export function TeacherTopbar() {
  // As with the admin console: no notification route exists for teachers yet,
  // so no bell is rendered.
  return <AppTopbar groups={TEACHER_NAV} />;
}

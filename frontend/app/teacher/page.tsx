import type { Metadata } from "next";

import { DashboardShell, PlaceholderPanel } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/services/session.service";

export const metadata: Metadata = {
  title: "Teacher Dashboard — ProctorAI",
};

export default async function TeacherPage() {
  const profile = await requireRole("TEACHER");

  return (
    <DashboardShell
      role="TEACHER"
      email={profile.email}
      fullName={profile.full_name}
      title="Teacher dashboard"
      description="Create assessments, monitor live sessions, and review integrity reports."
    >
      <PlaceholderPanel
        label="This is the teacher page"
        note="Exam creation and session review tools will be built here in a later module."
      />
    </DashboardShell>
  );
}

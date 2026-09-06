import type { Metadata } from "next";

import { DashboardShell, PlaceholderPanel } from "@/components/dashboard/dashboard-shell";
import { requireRole } from "@/lib/services/session.service";

export const metadata: Metadata = {
  title: "Student Dashboard — ProctorAI",
};

export default async function StudentPage() {
  const profile = await requireRole("STUDENT");

  return (
    <DashboardShell
      role="STUDENT"
      email={profile.email}
      fullName={profile.full_name}
      title="Student dashboard"
      description="View your upcoming exams and access your results."
    >
      <PlaceholderPanel
        label="This is the student page"
        note="Your assigned exams and results will appear here in a later module."
      />
    </DashboardShell>
  );
}

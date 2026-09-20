import type { Metadata } from "next";

import { AssignmentsTabs } from "@/components/admin/assignments-tabs";
import { PageHeader } from "@/components/shared/page-header";
import { createClient } from "@/lib/supabase/server";
import { adminService } from "@/lib/services/admin.service";
import type {
  AcademicSession,
  EnrollmentHealth,
  EnrollmentRosterRow,
  Program,
  Section,
  SectionEnrollment,
  Semester,
  SubjectEnrollment,
  TeacherAssignment,
} from "@/lib/types/admin";
import type { Profile } from "@/lib/types/auth";

export const metadata: Metadata = { title: "Assignments — ProctorAI Admin" };

const TABS = ["teaching", "sections", "subjects"] as const;
type TabId = (typeof TABS)[number];

export default async function AssignmentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supabase = await createClient();
  const params = await searchParams;
  // So the dashboard's "needs attention" card can link straight to the roster
  // instead of landing the admin on Teaching and making them find it.
  const requested = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const defaultTab = TABS.includes(requested as TabId) ? (requested as TabId) : "teaching";

  const [
    teacherAssignments,
    sectionEnrollments,
    subjectEnrollments,
    sections,
    semesters,
    programs,
    sessions,
    approvedUsers,
    roster,
    health,
  ] = await Promise.all([
    adminService.listResource(supabase, "teacher_assignments"),
    adminService.listResource(supabase, "section_enrollments"),
    adminService.listResource(supabase, "subject_enrollments"),
    adminService.listResource(supabase, "sections"),
    adminService.listResource(supabase, "semesters"),
    adminService.listResource(supabase, "programs"),
    adminService.listResource(supabase, "academic_sessions"),
    // Only approved users can be assigned — the DB triggers in migration 008
    // reject anyone else, so don't offer them in the picker either.
    adminService.listUsers(supabase, { status: "APPROVED", pageSize: 100 }),
    // Derived views, not tables: one row per student with whatever is wrong
    // with their placement. See migration 029.
    adminService.getEnrollmentRoster(supabase),
    adminService.getEnrollmentHealth(supabase),
  ]);

  const teachers = (approvedUsers.rows as Profile[]).filter((u) => u.role === "TEACHER");
  const students = (approvedUsers.rows as Profile[]).filter((u) => u.role === "STUDENT");

  return (
    <>
      <PageHeader
        title="Assignments"
        description="Link teachers to what they teach, and place students in their sections. Core subjects follow from the curriculum automatically."
      />

      <AssignmentsTabs
        teacherAssignments={teacherAssignments as TeacherAssignment[]}
        sectionEnrollments={sectionEnrollments as SectionEnrollment[]}
        subjectEnrollments={subjectEnrollments as SubjectEnrollment[]}
        sections={sections as Section[]}
        semesters={semesters as Semester[]}
        programs={programs as Program[]}
        sessions={sessions as AcademicSession[]}
        roster={roster as EnrollmentRosterRow[]}
        health={health as EnrollmentHealth}
        teachers={teachers}
        students={students}
        defaultTab={defaultTab}
      />
    </>
  );
}

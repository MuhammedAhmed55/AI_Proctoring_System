import type { Metadata } from "next";

import { AssignmentsTabs } from "@/components/admin/assignments-tabs";
import { createClient } from "@/lib/supabase/server";
import { adminService } from "@/lib/services/admin.service";
import type {
  AcademicSession,
  Program,
  Section,
  SectionEnrollment,
  Semester,
  Subject,
  SubjectEnrollment,
  TeacherAssignment,
} from "@/lib/types/admin";
import type { Profile } from "@/lib/types/auth";

export const metadata: Metadata = { title: "Assignments — ProctorAI Admin" };

export default async function AssignmentsPage() {
  const supabase = await createClient();

  const [
    teacherAssignments,
    sectionEnrollments,
    subjectEnrollments,
    subjects,
    sections,
    semesters,
    programs,
    sessions,
    approvedUsers,
  ] = await Promise.all([
    adminService.listResource(supabase, "teacher_assignments"),
    adminService.listResource(supabase, "section_enrollments"),
    adminService.listResource(supabase, "subject_enrollments"),
    adminService.listResource(supabase, "subjects"),
    adminService.listResource(supabase, "sections"),
    adminService.listResource(supabase, "semesters"),
    adminService.listResource(supabase, "programs"),
    adminService.listResource(supabase, "academic_sessions"),
    // Only approved users can be assigned — the DB triggers in migration 008
    // reject anyone else, so don't offer them in the picker either.
    adminService.listUsers(supabase, { status: "APPROVED", pageSize: 100 }),
  ]);

  const teachers = (approvedUsers.rows as Profile[]).filter((u) => u.role === "TEACHER");
  const students = (approvedUsers.rows as Profile[]).filter((u) => u.role === "STUDENT");

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Assignments</h1>
        <p className="text-muted-foreground text-pretty">
          Link teachers to what they teach, and students to what they study. Only approved accounts
          can be assigned.
        </p>
      </header>

      <AssignmentsTabs
        teacherAssignments={teacherAssignments as TeacherAssignment[]}
        sectionEnrollments={sectionEnrollments as SectionEnrollment[]}
        subjectEnrollments={subjectEnrollments as SubjectEnrollment[]}
        subjects={subjects as Subject[]}
        sections={sections as Section[]}
        semesters={semesters as Semester[]}
        programs={programs as Program[]}
        sessions={sessions as AcademicSession[]}
        teachers={teachers}
        students={students}
      />
    </div>
  );
}

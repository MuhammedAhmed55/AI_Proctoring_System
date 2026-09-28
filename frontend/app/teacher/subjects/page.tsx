import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { TeacherSubjectsTable } from "@/components/teacher/subjects-table";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";
import { effectiveTestStatus } from "@/lib/types/teacher";

export const metadata: Metadata = { title: "My subjects — ProctorAI Teacher" };

export default async function TeacherSubjectsPage() {
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();

  const [assignments, tests] = await Promise.all([
    teacherService.listAssignments(supabase, profile.id),
    teacherService.listTests(supabase, profile.id),
  ]);

  const now = new Date();

  // One row per subject, with the sections it is taught to folded in — a
  // teacher thinks in subjects, but the assignment grain is subject+section.
  const bySubject = new Map<
    string,
    {
      subjectId: string;
      code: string;
      title: string;
      sections: { id: string; name: string }[];
      students: Set<string>;
    }
  >();

  for (const a of assignments) {
    const entry = bySubject.get(a.subject_id) ?? {
      subjectId: a.subject_id,
      code: a.subject_code,
      title: a.subject_title,
      sections: [],
      students: new Set<string>(),
    };
    entry.sections.push({ id: a.section_id, name: a.section_name });
    for (const id of a.student_ids) entry.students.add(id);
    bySubject.set(a.subject_id, entry);
  }

  const subjects = [...bySubject.values()].sort((a, b) => a.code.localeCompare(b.code));

  const activeTestCount = (subjectId: string) =>
    tests.filter(
      (t) =>
        t.subject_id === subjectId &&
        ["SCHEDULED", "LIVE"].includes(effectiveTestStatus(t, now)),
    ).length;

  return (
    <>
      <PageHeader
        title="My subjects"
        description="Subjects an administrator has assigned to you. Assignments are managed centrally and cannot be changed from here."
      />

      <TeacherSubjectsTable
        rows={subjects.map((subject) => ({
          subjectId: subject.subjectId,
          code: subject.code,
          title: subject.title,
          sections: subject.sections,
          studentCount: subject.students.size,
          activeTests: activeTestCount(subject.subjectId),
        }))}
      />
    </>
  );
}

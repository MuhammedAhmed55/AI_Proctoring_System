import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { SubjectsTable } from "@/components/student/subjects-table";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { studentService } from "@/lib/services/student.service";

export const metadata: Metadata = { title: "My subjects — ProctorAI Student" };

export default async function StudentSubjectsPage() {
  await requireRole("STUDENT");
  const supabase = await createClient();

  // One row per enrolled subject, including any the university has not
  // assigned a teacher to yet — those read "Not assigned" rather than being
  // dropped, which used to make a student's own subject vanish (migration 030).
  //
  // Every subject a student takes is core: the curriculum is the whole list,
  // and placement enrols them in all of it. There is nothing here for a student
  // to choose, so there is no second tab (migration 033).
  const subjects = await studentService.listSubjects(supabase);

  return (
    <>
      <PageHeader
        title="My subjects"
        description="The courses you are enrolled in, who teaches them, and how you are doing."
      />

      <SubjectsTable subjects={subjects} />
    </>
  );
}

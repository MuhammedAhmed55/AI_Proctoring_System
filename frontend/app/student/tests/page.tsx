import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { StudentTests } from "@/components/student/student-tests";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { studentService } from "@/lib/services/student.service";

export const metadata: Metadata = { title: "My tests — ProctorAI Student" };

export default async function StudentTestsPage() {
  await requireRole("STUDENT");
  const supabase = await createClient();

  // student_list_tests() only ever returns tests this student is enrolled for,
  // in both the section and the subject. Eligibility is applied inside the
  // database, not filtered here.
  const tests = await studentService.listTests(supabase);

  return (
    <>
      <PageHeader
        title="My tests"
        description="Only tests for the subjects and sections you are enrolled in."
      />
      <StudentTests tests={tests} />
    </>
  );
}

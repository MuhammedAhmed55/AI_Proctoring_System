import type { Metadata } from "next";
import { BarChart3 } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ReportsTabs } from "@/components/teacher/reports-tabs";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";
import {
  overallPerformance,
  performanceBySection,
  performanceByStudent,
  performanceBySubject,
  performanceByTest,
} from "@/lib/services/teacher-analytics";

export const metadata: Metadata = { title: "Reports — ProctorAI Teacher" };

export default async function TeacherReportsPage() {
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();

  const { tests, results } = await teacherService.getOverview(supabase, profile.id);

  const overall = overallPerformance(results);
  const byTest = performanceByTest(tests, results);
  const bySubject = performanceBySubject(results);
  const bySection = performanceBySection(results);
  const byStudent = performanceByStudent(results);

  const hasData = overall.graded > 0;

  return (
    <>
      <PageHeader
        title="Reports"
        description="Performance across your own subjects, sections and tests. Nothing outside your assignments is included."
      />

      {!hasData ? (
        <EmptyState
          icon={BarChart3}
          title="No results to report on yet"
          description="Reports are built from submitted attempts. Once students complete one of your tests, their results appear here."
          variant="block"
        />
      ) : (
        <ReportsTabs
          overall={overall}
          byTest={byTest}
          bySubject={bySubject}
          bySection={bySection}
          byStudent={byStudent}
        />
      )}
    </>
  );
}

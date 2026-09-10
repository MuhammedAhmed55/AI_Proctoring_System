import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { ResultsTable } from "@/components/teacher/results-table";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";

export const metadata: Metadata = { title: "Results — ProctorAI Teacher" };

export default async function TeacherResultsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();

  const params = await searchParams;
  const rawTest = Array.isArray(params.test) ? params.test[0] : params.test;

  // Scoped by the query itself (tests.teacher_id) and again by RLS, so another
  // teacher's attempts are not reachable by editing the ?test= parameter.
  const results = await teacherService.listResults(supabase, profile.id);
  const initialTestId = results.some((r) => r.test?.id === rawTest) ? rawTest : undefined;

  // One extra read for the whole table rather than one per row.
  const reviews = await teacherService.listAttemptReviews(
    supabase,
    results.map((row) => row.id),
  );

  return (
    <>
      <PageHeader
        title="Results"
        description="Attempts on tests you own. Results for other teachers' tests are not accessible."
      />
      <ResultsTable results={results} reviews={reviews} initialTestId={initialTestId} />
    </>
  );
}

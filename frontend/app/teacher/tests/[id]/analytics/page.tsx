import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileBarChart } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { ExamAnalytics } from "@/components/teacher/exam-analytics";
import { TestStatusBadge } from "@/components/teacher/test-status-badge";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";
import { AuthServiceError } from "@/lib/services/auth.service";
import { effectiveTestStatus } from "@/lib/types/teacher";

/**
 * The exam's own title for the tab, read once per request and shared with the
 * page through cache(). Previously every exam's analytics opened a tab reading
 * "Exam analytics", which is exactly the case where the name matters: these
 * are compared against each other.
 */
const loadTest = cache(async (id: string) => {
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();
  try {
    return await teacherService.getTest(supabase, id, profile.id);
  } catch (error) {
    if (error instanceof AuthServiceError) return null;
    throw error;
  }
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const test = await loadTest(id);
  if (!test) return { title: "Exam analytics · Teacher" };
  return { title: `${test.title} analytics · Teacher` };
}

/**
 * One exam's own analytics.
 *
 * Separate from /teacher/analytics, which answers "how are my classes doing"
 * across every test. This page answers "how did THIS exam go, and who do I
 * still need to look at" — a different question with a different worklist.
 */
export default async function TeacherExamAnalyticsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();

  let analytics;
  try {
    // Checks ownership before anything else. A guessed id 404s rather than
    // confirming that a test exists.
    analytics = await teacherService.getExamAnalytics(supabase, id, profile.id);
  } catch (error) {
    // 404 means "not yours or not there" and should look like a missing page.
    // Anything else — a migration not yet applied, say — carries a message
    // worth showing, so it goes to the error boundary rather than a 404.
    if (error instanceof AuthServiceError && error.status === 404) notFound();
    throw error;
  }

  const test = await loadTest(id);
  // getExamAnalytics above has already refused a test that is not this
  // teacher's, so this is belt and braces — and it is what narrows the type
  // for the rest of the page.
  if (!test) notFound();

  const allResults = await teacherService.listResults(supabase, profile.id);
  const attempts = allResults.filter((row) => row.test?.id === id);
  const reviews = await teacherService.listAttemptReviews(
    supabase,
    attempts.map((a) => a.id),
  );

  return (
    <>
      <Link
        href={`/teacher/tests/${id}`}
        className="inline-flex w-fit items-center gap-2 rounded-md text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to test
      </Link>

      <PageHeader
        title={analytics.test.title}
        description={`${test.subject?.code ?? "—"} · Section ${test.section?.name ?? "—"} · ${analytics.test.total_marks} marks`}
        actions={
          <div className="flex items-center gap-3">
            <TestStatusBadge status={effectiveTestStatus(test)} />
            <Button variant="outline" size="sm" render={<Link href={`/teacher/results?test=${id}`} />} nativeButton={false}>
              <FileBarChart className="size-4" aria-hidden />
              All results
            </Button>
          </div>
        }
      />

      <ExamAnalytics analytics={analytics} attempts={attempts} reviews={reviews} />
    </>
  );
}

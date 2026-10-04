import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BarChart3 } from "lucide-react";

import { AttemptHeader } from "@/components/teacher/attempt-header";
import { AttemptReview } from "@/components/teacher/attempt-review";
import { DownloadReportButton } from "@/components/teacher/download-report-button";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";
import type { ProctoringEventRow, ProctoringReportRow } from "@/lib/types/teacher";

/**
 * One read per request, shared by generateMetadata and the page body — React's
 * cache() dedupes it, so naming the student and the exam in the <title> costs
 * nothing. Every attempt used to open a tab titled just "Attempt", which is
 * unusable when three are open side by side, and reviewing attempts side by
 * side is what this page is for.
 */
const loadAttempt = cache(async (attemptId: string) => {
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();
  // Resolved from this teacher's own results, so an attempt on someone else's
  // test is simply absent — a guessed id is a 404, not a leak.
  const results = await teacherService.listResults(supabase, profile.id);
  return results.find((row) => row.id === attemptId) ?? null;
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}): Promise<Metadata> {
  const { attemptId } = await params;
  const attempt = await loadAttempt(attemptId);
  if (!attempt) return { title: "Attempt not found · Teacher" };
  const student = attempt.student?.full_name ?? attempt.student?.email ?? "Attempt";
  const test = attempt.test?.title;
  return { title: test ? `${student} · ${test}` : `${student} · Attempt` };
}

export default async function TeacherAttemptPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  const supabase = await createClient();

  const attempt = await loadAttempt(attemptId);
  if (!attempt) notFound();

  const [{ report, events }, review, evidence] = await Promise.all([
    teacherService.getProctoringReport(supabase, attemptId),
    teacherService.getAttemptReview(supabase, attemptId),
    teacherService.getAttemptEvidence(supabase, attemptId),
  ]);

  return (
    <>
      <AttemptHeader
        attempt={attempt}
        review={review}
        actions={
          <>
            {attempt.test?.id && (
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href={`/teacher/tests/${attempt.test.id}/analytics`} />}
              >
                <BarChart3 className="size-4" aria-hidden />
                Exam analytics
              </Button>
            )}
            <DownloadReportButton attemptId={attemptId} />
          </>
        }
      />

      <AttemptReview
        attempt={attempt}
        report={report as ProctoringReportRow | null}
        events={events as ProctoringEventRow[]}
        evidence={evidence}
        review={review}
        reviewerName={review?.reviewer_name ?? null}
      />
    </>
  );
}

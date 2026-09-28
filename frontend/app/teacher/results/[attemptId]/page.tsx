import type { Metadata } from "next";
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

export const metadata: Metadata = { title: "Attempt — ProctorAI Teacher" };

export default async function TeacherAttemptPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();

  // Resolved from this teacher's own results, so an attempt on someone else's
  // test is simply absent — a guessed id is a 404, not a leak.
  const results = await teacherService.listResults(supabase, profile.id);
  const attempt = results.find((row) => row.id === attemptId);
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

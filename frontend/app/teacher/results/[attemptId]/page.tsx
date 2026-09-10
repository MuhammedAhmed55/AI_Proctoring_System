import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BarChart3 } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { AttemptReview } from "@/components/teacher/attempt-review";
import { DownloadReportButton } from "@/components/teacher/download-report-button";
import { AttemptStatusBadge } from "@/components/teacher/test-status-badge";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";
import {
  percentage,
  type ProctoringEventRow,
  type ProctoringReportRow,
} from "@/lib/types/teacher";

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

  const pct = percentage(attempt.score, attempt.total_marks);

  return (
    <>
      <Link
        href="/teacher/results"
        className="inline-flex w-fit items-center gap-2 rounded-md text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to results
      </Link>

      <PageHeader
        title={attempt.student?.full_name ?? attempt.student?.email ?? "Attempt"}
        description={`${attempt.test?.title ?? "—"} · ${attempt.test?.subject?.code ?? "—"} · Section ${attempt.test?.section?.name ?? "—"}`}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <AttemptStatusBadge status={attempt.status} />
            <span className="text-sm font-semibold tabular-nums">
              {attempt.score ?? "—"} / {attempt.total_marks ?? "—"}
              {pct !== null && ` (${pct}%)`}
            </span>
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
          </div>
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

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { AttemptStatusBadge } from "@/components/teacher/test-status-badge";
import {
  ProctoringReport,
  type ProctoringEventRow,
  type ProctoringReportRow,
} from "@/components/teacher/proctoring-report";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";
import { percentage } from "@/lib/types/teacher";
import { formatDateTime } from "@/lib/utils";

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

  const { report, events } = await teacherService.getProctoringReport(supabase, attemptId);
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
          <div className="flex items-center gap-3">
            <AttemptStatusBadge status={attempt.status} />
            <span className="text-sm font-semibold tabular-nums">
              {attempt.score ?? "—"} / {attempt.total_marks ?? "—"}
              {pct !== null && ` (${pct}%)`}
            </span>
          </div>
        }
      />

      <dl className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3">
        <Fact label="Started" value={formatDateTime(attempt.started_at)} />
        <Fact label="Submitted" value={formatDateTime(attempt.submitted_at)} />
        <Fact label="Recorded events" value={String(events.length)} />
      </dl>

      <ProctoringReport
        report={report as ProctoringReportRow | null}
        events={events as ProctoringEventRow[]}
      />
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 bg-card p-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium">{value}</dd>
    </div>
  );
}

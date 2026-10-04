import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BarChart3, Users } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { IdentityCell } from "@/components/shared/user-avatar";
import { ProctoringPanel } from "@/components/teacher/proctoring-panel";
import { PublishActions } from "@/components/teacher/publish-actions";
import { QuestionManager } from "@/components/teacher/question-manager";
import { TestEditorTabs } from "@/components/teacher/test-editor-tabs";
import { TestForm } from "@/components/teacher/test-form";
import { TestPreview } from "@/components/teacher/test-preview";
import { TestStatusBadge } from "@/components/teacher/test-status-badge";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";
import { AuthServiceError } from "@/lib/services/auth.service";
import { effectiveTestStatus } from "@/lib/types/teacher";

/**
 * The test, read once per request.
 *
 * getTest re-checks ownership. Another teacher's test is invisible under RLS,
 * so a guessed id is a 404 here rather than a leak that it exists. Returning
 * null instead of throwing lets generateMetadata ask the same question without
 * having to catch — and cache() means asking it twice costs one query.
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
  if (!test) return { title: "Test not found · Teacher" };
  return { title: `${test.title} · ${test.subject?.code ?? "Test"}` };
}

/** Splits a stored timestamp back into the date and time inputs the form uses. */
function splitSchedule(iso: string | null) {
  if (!iso) return { date: "", time: "" };
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

export default async function TeacherTestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();

  const test = await loadTest(id);
  if (!test) notFound();

  const [questions, settings, assignments, eligible] = await Promise.all([
    teacherService.listQuestions(supabase, id),
    teacherService.getProctoringSettings(supabase, id),
    teacherService.listAssignments(supabase, profile.id),
    teacherService.listEligibleStudents(supabase, id),
  ]);

  const status = effectiveTestStatus(test);
  const locked = status === "LIVE" || status === "COMPLETED";
  const lockedReason =
    status === "LIVE"
      ? "This test is live. It cannot be changed while students are sitting it."
      : "This test has finished. Its questions and settings are kept as they were.";

  const schedule = splitSchedule(test.scheduled_at);

  return (
    <>
      <Link
        href="/teacher/tests"
        className="inline-flex w-fit items-center gap-2 rounded-md text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to tests
      </Link>

      <PageHeader
        title={test.title}
        description={`${test.subject?.title ?? "—"} (${test.subject?.code ?? "—"}) · Section ${
          test.section?.name ?? "—"
        }`}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <TestStatusBadge status={status} />
            {/* Only once the exam has run: analytics on a draft would be an
                empty page with a "not started" count and nothing else. */}
            {status !== "DRAFT" && (
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href={`/teacher/tests/${test.id}/analytics`} />}
              >
                <BarChart3 className="size-4" aria-hidden />
                Analytics
              </Button>
            )}
            <PublishActions
              testId={test.id}
              title={test.title}
              status={status}
              eligibleCount={eligible.length}
            />
          </div>
        }
      />

      <TestEditorTabs
        questionCount={questions.length}
        details={
          <div className="max-w-3xl rounded-lg border border-border bg-card p-5 sm:p-6">
            <TestForm
              assignments={assignments}
              testId={test.id}
              submitLabel="Save changes"
              cancelHref="/teacher/tests"
              disabled={locked}
              disabledReason={locked ? lockedReason : undefined}
              initial={{
                subjectId: test.subject_id,
                sectionId: test.section_id,
                title: test.title,
                description: test.description ?? "",
                date: schedule.date,
                time: schedule.time,
                durationMinutes: test.duration_minutes ? String(test.duration_minutes) : "",
              }}
            />
          </div>
        }
        questions={
          <QuestionManager
            testId={test.id}
            questions={questions}
            readOnly={locked}
            readOnlyReason={locked ? lockedReason : undefined}
          />
        }
        proctoring={
          settings ? (
            <ProctoringPanel
              testId={test.id}
              settings={settings}
              readOnly={locked}
              readOnlyReason={locked ? lockedReason : undefined}
            />
          ) : (
            <EmptyState
              icon={Users}
              title="Proctoring settings unavailable"
              description="The configuration row for this test could not be loaded. Reload the page to try again."
              variant="block"
            />
          )
        }
        preview={<TestPreview test={test} questions={questions} settings={settings} />}
      />

      <Section
        title="Eligible students"
        description="Worked out from enrolment — nobody is added by hand"
      >
        {eligible.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No eligible students"
            description="A student qualifies by being enrolled in BOTH this section and this subject, with an approved account. Ask an administrator to check the enrolments."
            variant="block"
          />
        ) : (
          <>
            <p className="text-sm text-muted-foreground text-pretty">
              {eligible.length} {eligible.length === 1 ? "student is" : "students are"} enrolled in
              both this section and this subject, so {eligible.length === 1 ? "they" : "they"} will
              see the test once it is published.
            </p>
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
              {eligible.map((student) => (
                <li
                  key={student.student_id}
                  className="flex items-center gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <IdentityCell
                      name={student.full_name}
                      email={student.email}
                      seed={student.student_id}
                    />
                  </div>
                  {student.has_attempt && (
                    <span className="shrink-0 rounded-full bg-emerald-500/12 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-emerald-700 dark:text-emerald-400">
                      Attempted
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>
    </>
  );
}

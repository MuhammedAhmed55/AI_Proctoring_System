import type { Metadata } from "next";
import { Check, FileBarChart, Minus, X } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { studentService } from "@/lib/services/student.service";
import { percentage } from "@/lib/types/teacher";
import { cn, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Results · Student" };

export default async function StudentResultsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole("STUDENT");
  const supabase = await createClient();

  const params = await searchParams;
  const rawAttempt = Array.isArray(params.attempt) ? params.attempt[0] : params.attempt;

  const tests = await studentService.listTests(supabase);
  const completed = tests.filter(
    (t) => t.attempt_status === "SUBMITTED" || t.attempt_status === "AUTO_SUBMITTED",
  );

  // Only ever the caller's own attempt: student_attempt_review() re-derives the
  // owner from auth.uid() and refuses anyone else's, so an id pasted into the
  // query string cannot open a classmate's paper.
  const selected = completed.find((t) => t.attempt_id === rawAttempt);
  const review = selected?.attempt_id
    ? await studentService.getAttemptReview(supabase, selected.attempt_id)
    : null;

  return (
    <>
      <PageHeader
        title="Results"
        description="Your own results only. Marking happens on the server when a test is submitted."
      />

      {completed.length === 0 ? (
        <EmptyState
          icon={FileBarChart}
          title="No results available"
          description="Once you submit a test, your marked result appears here."
          variant="block"
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <Th>Test</Th>
                  <Th className="hidden sm:table-cell">Subject</Th>
                  <Th className="hidden md:table-cell">Teacher</Th>
                  <Th className="text-right">Score</Th>
                  <Th className="text-right">Percentage</Th>
                  <Th className="hidden text-right lg:table-cell">Submitted</Th>
                </tr>
              </thead>
              <tbody>
                {completed.map((test) => {
                  const pct = percentage(test.attempt_score, test.total_marks);
                  const isSelected = test.attempt_id === rawAttempt;
                  return (
                    <tr
                      key={test.id}
                      className={cn(
                        "border-b border-border last:border-0",
                        isSelected && "bg-primary/5",
                      )}
                    >
                      <td className="px-4 py-3">
                        <a
                          href={`/student/results?attempt=${test.attempt_id}`}
                          className="relative rounded-md font-medium outline-none after:absolute after:inset-x-0 after:-inset-y-3 after:content-[''] hover:text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                          {test.title}
                        </a>
                      </td>
                      <td className="hidden px-4 py-3 text-muted-foreground sm:table-cell">
                        {test.subject_code}
                      </td>
                      <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">
                        {test.teacher_name}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">
                        {test.attempt_score ?? "—"} / {test.total_marks}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={cn(
                            "font-semibold tabular-nums",
                            pct !== null && pct < 50 && "text-destructive",
                            pct !== null &&
                              pct >= 80 &&
                              "text-emerald-700 dark:text-emerald-400",
                          )}
                        >
                          {pct === null ? "—" : `${pct}%`}
                        </span>
                      </td>
                      <td className="hidden px-4 py-3 text-right whitespace-nowrap text-muted-foreground lg:table-cell">
                        {test.attempt_status === "AUTO_SUBMITTED" ? "Auto-submitted" : "Submitted"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selected && review && (
        <Section
          title={`Review: ${selected.title}`}
          description={`Submitted ${formatDateTime(review.submitted_at)} · ${review.score} of ${review.total_marks} marks`}
        >
          {/* Only the student's own choice and whether it was right — never the
              correct option, so reviewing cannot leak the key for a test a
              classmate may still be sitting. */}
          <ol className="flex flex-col gap-3">
            {review.questions.map((q) => (
              <li
                key={q.id}
                className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4"
              >
                <div className="flex items-start gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold tabular-nums">
                    {q.position}
                  </span>
                  <p className="flex-1 text-sm font-medium text-pretty">{q.prompt}</p>
                  <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                    {q.marks_awarded} / {q.marks}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 pl-9 text-sm">
                  <Verdict correct={q.is_correct} answered={q.selected_option_id !== null} />
                  <span className="min-w-0 break-words text-muted-foreground">
                    {q.selected_content ?? "Not answered"}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </Section>
      )}
    </>
  );
}

function Verdict({ correct, answered }: { correct: boolean | null; answered: boolean }) {
  if (!answered) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium whitespace-nowrap text-muted-foreground">
        <Minus className="size-3" aria-hidden />
        Unanswered
      </span>
    );
  }
  if (correct) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-emerald-700 dark:text-emerald-400">
        <Check className="size-3" aria-hidden />
        Correct
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive/12 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-destructive">
      <X className="size-3" aria-hidden />
      Incorrect
    </span>
  );
}

function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th
      scope="col"
      className={cn(
        "px-4 py-2.5 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase",
        className,
      )}
    >
      {children}
    </th>
  );
}

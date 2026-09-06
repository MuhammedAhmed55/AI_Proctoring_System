import { CalendarClock, Clock, Eye, FileQuestion } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import type { ProctoringSettings, TestQuestion, TestWithContext } from "@/lib/types/teacher";
import { formatDateTime } from "@/lib/utils";

/**
 * The test roughly as a student will meet it.
 *
 * Read-only by construction: this is a server component that renders already
 * fetched rows and posts nothing. There is no code path here that could create
 * an attempt — and none exists elsewhere either, since teachers have no INSERT
 * policy on test_attempts (migration 016).
 *
 * The one deliberate difference from the student view is that correct answers
 * are marked, because the point of previewing is to check them.
 */
export function TestPreview({
  test,
  questions,
  settings,
}: {
  test: TestWithContext;
  questions: TestQuestion[];
  settings: ProctoringSettings | null;
}) {
  const activeRules = settings
    ? [
        settings.camera_enabled && "Camera required",
        settings.fullscreen_enforced && "Fullscreen enforced",
        settings.tab_monitoring && `Tab switching flagged after ${settings.tab_violation_threshold}`,
        settings.phone_detection && `Phone flagged after ${settings.phone_detection_threshold}`,
        settings.book_detection && `Books flagged after ${settings.book_detection_threshold}`,
        settings.multiple_face_detection &&
          `Multiple faces flagged after ${settings.multiple_face_threshold}`,
      ].filter((rule): rule is string => Boolean(rule))
    : [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-3.5 py-2.5 text-sm text-muted-foreground">
        <Eye className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        <span className="text-pretty">
          Preview only. Nothing here is recorded, and no attempt is created. Correct answers are
          highlighted for you and are never shown to students.
        </span>
      </div>

      <article className="flex flex-col gap-6 rounded-lg border border-border bg-card p-5 sm:p-6">
        <header className="flex flex-col gap-3 border-b border-border pb-5">
          <h2 className="text-xl font-semibold tracking-tight text-pretty">{test.title}</h2>
          {test.description && (
            <p className="text-sm text-muted-foreground text-pretty">{test.description}</p>
          )}

          <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <Meta label="Subject" value={`${test.subject?.title ?? "—"} (${test.subject?.code ?? "—"})`} />
            <Meta label="Section" value={test.section?.name ?? "—"} />
            <Meta
              label="Starts"
              value={test.scheduled_at ? formatDateTime(test.scheduled_at) : "Not scheduled"}
              icon={CalendarClock}
            />
            <Meta
              label="Duration"
              value={test.duration_minutes ? `${test.duration_minutes} minutes` : "Not set"}
              icon={Clock}
            />
          </dl>

          <p className="text-sm">
            <span className="font-medium">{questions.length}</span>{" "}
            {questions.length === 1 ? "question" : "questions"} ·{" "}
            <span className="font-medium">{test.total_marks}</span> marks total
          </p>

          {activeRules.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {activeRules.map((rule) => (
                <span
                  key={rule}
                  className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground"
                >
                  {rule}
                </span>
              ))}
            </div>
          )}
        </header>

        {questions.length === 0 ? (
          <EmptyState
            icon={FileQuestion}
            title="Nothing to preview yet"
            description="Add questions and they will appear here exactly as students will see them."
          />
        ) : (
          <ol className="flex flex-col gap-6">
            {questions.map((question, index) => (
              <li key={question.id} className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="text-sm font-medium text-pretty">
                    <span className="mr-2 text-muted-foreground tabular-nums">{index + 1}.</span>
                    {question.prompt}
                  </p>
                  <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">
                    {question.marks} {question.marks === 1 ? "mark" : "marks"}
                  </span>
                </div>

                <ul className="flex flex-col gap-2 pl-6">
                  {question.options.map((option, optionIndex) => (
                    <li
                      key={option.id}
                      className={
                        option.is_correct
                          ? "flex items-center gap-2.5 rounded-lg border border-emerald-600/40 bg-emerald-500/8 px-3 py-2 text-sm dark:border-emerald-400/40"
                          : "flex items-center gap-2.5 rounded-lg border border-border px-3 py-2 text-sm"
                      }
                    >
                      {/* Inert: a preview must not be answerable. */}
                      <span
                        aria-hidden
                        className="flex size-4 shrink-0 items-center justify-center rounded-full border border-input"
                      />
                      <span className="mr-1 text-xs font-medium text-muted-foreground">
                        {String.fromCharCode(65 + optionIndex)}
                      </span>
                      <span className="min-w-0 break-words">{option.content}</span>
                      {option.is_correct && (
                        <span className="ml-auto shrink-0 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          Correct
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </article>
    </div>
  );
}

function Meta({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: typeof CalendarClock;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {Icon && <Icon className="size-3.5" strokeWidth={1.75} aria-hidden />}
        {label}
      </dt>
      <dd className="truncate text-sm font-medium">{value}</dd>
    </div>
  );
}

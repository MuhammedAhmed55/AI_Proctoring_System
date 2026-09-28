import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

import { UserAvatar } from "@/components/shared/user-avatar";
import { AttemptStatusBadge } from "@/components/teacher/test-status-badge";
import {
  DECISION_LABELS,
  DECISION_STYLES,
  percentage,
  type AttemptReview,
  type ResultRow,
} from "@/lib/types/teacher";
import { cn } from "@/lib/utils";

/**
 * Who, what, and how it ended — the first thing read on the review page.
 *
 * This replaced the standard PageHeader here, and only here. PageHeader puts
 * everything that is not the title into one right-hand actions slot, which on
 * this page meant the status, the score and two buttons sat in a single row at
 * the same visual weight: the outcome of the attempt was formatted like a
 * toolbar. A review page's identity block has to carry more than a title, so
 * it gets its own treatment rather than bending the shared one out of shape.
 *
 * The score is deliberately smaller here than in the Overview tab. This is the
 * glance — the figure that stays on screen whichever tab is open; the tab has
 * the marks, the priority and the decision set out properly.
 */
export function AttemptHeader({
  attempt,
  review,
  actions,
}: {
  attempt: ResultRow;
  review: AttemptReview | null;
  /** Exam analytics and the PDF download, passed in so this stays a server component. */
  actions: ReactNode;
}) {
  const name = attempt.student?.full_name ?? attempt.student?.email ?? "Attempt";
  const email = attempt.student?.email ?? "";
  const pct = percentage(attempt.score, attempt.total_marks);

  const context = [
    attempt.test?.title,
    attempt.test?.subject?.code,
    attempt.test?.section?.name && `Section ${attempt.test.section.name}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <header className="flex flex-col gap-5">
      <Link
        href="/teacher/results"
        className="group inline-flex w-fit items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors duration-(--duration-fast) outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft
          className="size-4 transition-transform duration-(--duration-fast) group-hover:-translate-x-0.5 motion-reduce:transition-none"
          aria-hidden
        />
        Back to results
      </Link>

      <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between xl:gap-8">
        <div className="flex min-w-0 items-start gap-4">
          <UserAvatar
            name={attempt.student?.full_name ?? null}
            email={email}
            seed={attempt.student?.id}
            className="size-11 text-sm sm:size-12"
          />
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h1 className="text-xl font-semibold tracking-tight text-pretty sm:text-2xl">
                {name}
              </h1>
              <AttemptStatusBadge status={attempt.status} />
              {review && (
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap",
                    DECISION_STYLES[review.decision],
                  )}
                >
                  {DECISION_LABELS[review.decision]}
                </span>
              )}
            </div>
            <p className="truncate text-sm text-muted-foreground">{context || "—"}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 xl:justify-end">
          <div className="flex flex-col">
            <span className="text-2xl leading-none font-semibold tracking-tight tabular-nums">
              {pct === null ? "—" : `${pct}%`}
            </span>
            <span className="mt-1.5 text-xs text-muted-foreground tabular-nums">
              {attempt.score ?? "—"} / {attempt.total_marks ?? "—"} marks
            </span>
          </div>

          <span aria-hidden className="hidden h-9 w-px bg-border sm:block" />

          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </div>
      </div>
    </header>
  );
}

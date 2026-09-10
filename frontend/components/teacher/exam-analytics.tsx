import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock, Users } from "lucide-react";

import { BarList, ProgressRing } from "@/components/shared/charts";
import { MetricCard } from "@/components/shared/metric-card";
import { Section } from "@/components/shared/section";
import {
  DECISION_LABELS,
  DECISION_STYLES,
  percentage,
  riskBand,
  type AttemptDecision,
  type ExamAnalytics as ExamAnalyticsData,
  type ResultRow,
} from "@/lib/types/teacher";
import { cn } from "@/lib/utils";

/**
 * One exam's cohort at a glance.
 *
 * The three headline cards follow the module's rule — participation, marks and
 * review load, the three questions a teacher actually opens this page to
 * answer. Everything else is plain sections and bars, not more cards.
 *
 * Every figure here comes from teacher_exam_analytics(), which derives the
 * eligible cohort from the enrollment tables rather than from a stored roster,
 * so "not started" cannot drift from who can actually sit the test.
 */
export function ExamAnalytics({
  analytics,
  attempts,
  reviews,
}: {
  analytics: ExamAnalyticsData;
  attempts: ResultRow[];
  reviews: Record<string, AttemptDecision>;
}) {
  const completionRate =
    analytics.eligible > 0
      ? Math.round((analytics.completed / analytics.eligible) * 100)
      : null;

  const marked = attempts
    .map((a) => percentage(a.score, a.total_marks))
    .filter((p): p is number => p !== null);

  // Fixed 20-point buckets rather than a computed range: a distribution whose
  // axis changes with the data is hard to compare between two exams.
  const buckets = [
    { label: "0–19%", min: 0, max: 19, tone: 5 as const },
    { label: "20–39%", min: 20, max: 39, tone: 4 as const },
    { label: "40–59%", min: 40, max: 59, tone: 3 as const },
    { label: "60–79%", min: 60, max: 79, tone: 2 as const },
    { label: "80–100%", min: 80, max: 100, tone: 1 as const },
  ].map((bucket) => ({
    label: bucket.label,
    value: marked.filter((p) => p >= bucket.min && p <= bucket.max).length,
    tone: bucket.tone,
  }));

  const riskBuckets = [
    { label: "None (0)", tone: 1 as const, match: (r: number) => r === 0 },
    { label: "Low (1–34)", tone: 2 as const, match: (r: number) => r > 0 && r < 35 },
    { label: "Medium (35–69)", tone: 4 as const, match: (r: number) => r >= 35 && r < 70 },
    { label: "High (70+)", tone: 5 as const, match: (r: number) => r >= 70 },
  ].map((bucket) => ({
    label: bucket.label,
    tone: bucket.tone,
    value: attempts.filter((a) => a.risk_score !== null && bucket.match(a.risk_score)).length,
  }));

  const scored = attempts.filter((a) => a.risk_score !== null).length;
  const decided = analytics.reviewed;
  const submitted = analytics.completed;

  const detections = [
    { label: "Tab switches", value: analytics.violation_totals.tab_violations, tone: 3 as const },
    { label: "Phone", value: analytics.violation_totals.phone_detections, tone: 5 as const },
    { label: "Book or notes", value: analytics.violation_totals.book_detections, tone: 4 as const },
    {
      label: "Multiple people",
      value: analytics.violation_totals.multiple_face_detections,
      tone: 5 as const,
    },
    { label: "Looking away", value: analytics.violation_totals.looking_away_events, tone: 2 as const },
    { label: "Face absent", value: analytics.violation_totals.face_absent_events, tone: 3 as const },
  ].filter((d) => d.value > 0);

  return (
    <div className="flex flex-col gap-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard
          label="Completed"
          value={analytics.completed}
          icon={CheckCircle2}
          hint={`of ${analytics.eligible} eligible ${analytics.eligible === 1 ? "student" : "students"}`}
          highlight
        />
        <MetricCard
          label="Average score"
          value={analytics.average_score}
          icon={Users}
          hint={
            analytics.average_score === null
              ? "No attempt has been marked yet"
              : `Highest ${analytics.highest_score}% · lowest ${analytics.lowest_score}%`
          }
        />
        <MetricCard
          label="Awaiting review"
          value={Math.max(0, submitted - decided)}
          icon={AlertTriangle}
          hint={
            submitted === 0
              ? "No submissions yet"
              : `${decided} of ${submitted} decided · ${analytics.flagged} flagged`
          }
          highlight={submitted - decided > 0}
        />
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Section
          title="Participation"
          description="Derived from section and subject enrollment, not a stored roster"
        >
          <div className="flex flex-wrap items-center gap-8 rounded-lg border border-border p-5">
            <ProgressRing
              value={completionRate}
              label="Completed"
              caption={`${analytics.completed} of ${analytics.eligible}`}
              tone={1}
            />
            <dl className="flex min-w-40 flex-col gap-3">
              <Stat
                icon={CheckCircle2}
                label="Completed"
                value={analytics.completed}
                tone="text-emerald-600 dark:text-emerald-400"
              />
              <Stat
                icon={Clock}
                label="In progress"
                value={analytics.in_progress}
                tone="text-sky-600 dark:text-sky-400"
              />
              <Stat
                icon={Users}
                label="Not started"
                value={analytics.not_started}
                tone="text-muted-foreground"
              />
            </dl>
          </div>
        </Section>

        <Section title="Score distribution" description={`${marked.length} marked`}>
          <div className="rounded-lg border border-border p-5">
            <BarList
              data={buckets}
              emptyLabel="No attempt has been marked yet."
              unit=""
            />
          </div>
        </Section>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Section
          title="Review priority"
          description={
            scored === 0
              ? "No attempt has a proctoring score yet"
              : `${scored} scored · average ${analytics.average_risk ?? 0}/100`
          }
        >
          <div className="flex flex-col gap-4 rounded-lg border border-border p-5">
            <BarList
              data={riskBuckets}
              emptyLabel="No proctoring reports have been generated for this exam."
            />
            {/* Repeated wherever a score appears. It is the single most
                misreadable number in the product. */}
            <p className="text-xs text-muted-foreground text-pretty">
              Priority ranks attempts for your attention. It is not a measure of whether any
              rule was broken.
            </p>
          </div>
        </Section>

        <Section
          title="Detections"
          description="Totals across every attempt on this exam"
        >
          <div className="rounded-lg border border-border p-5">
            <BarList
              data={detections}
              emptyLabel="No detections were recorded during this exam."
            />
          </div>
        </Section>
      </div>

      <Section
        title="Decisions"
        description={`${decided} of ${submitted} submitted ${submitted === 1 ? "attempt" : "attempts"} decided`}
      >
        <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4">
          {(
            [
              ["ACCEPTED", analytics.decisions.accepted],
              ["REJECTED", analytics.decisions.rejected],
              ["FLAGGED", analytics.decisions.flagged],
            ] as [AttemptDecision, number][]
          ).map(([decision, count]) => (
            <div key={decision} className="flex flex-col gap-1.5 bg-card p-4">
              <span
                className={cn(
                  "w-fit rounded-full px-2.5 py-1 text-xs font-medium",
                  DECISION_STYLES[decision],
                )}
              >
                {DECISION_LABELS[decision]}
              </span>
              <span className="text-2xl font-semibold tabular-nums">{count}</span>
            </div>
          ))}
          <div className="flex flex-col gap-1.5 bg-card p-4">
            <span className="w-fit rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
              Undecided
            </span>
            <span className="text-2xl font-semibold tabular-nums">
              {Math.max(0, submitted - decided)}
            </span>
          </div>
        </div>
      </Section>

      <Section
        title="Attempts needing attention"
        description="Highest review priority first. Undecided attempts only."
      >
        <PriorityList attempts={attempts} reviews={reviews} />
      </Section>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof Clock;
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <Icon className={cn("size-4 shrink-0", tone)} aria-hidden />
      <dt className="flex-1 text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** The worklist: what a teacher should look at next, and nothing else. */
function PriorityList({
  attempts,
  reviews,
}: {
  attempts: ResultRow[];
  reviews: Record<string, AttemptDecision>;
}) {
  const pending = attempts
    .filter(
      (a) =>
        !reviews[a.id] &&
        (a.status === "SUBMITTED" || a.status === "AUTO_SUBMITTED") &&
        ((a.risk_score ?? 0) > 0 || a.flagged),
    )
    .sort((a, b) => (b.risk_score ?? 0) - (a.risk_score ?? 0))
    .slice(0, 8);

  if (pending.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
        Nothing is waiting on you. Every submitted attempt with a proctoring score has been
        decided.
      </p>
    );
  }

  return (
    <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border">
      {pending.map((attempt) => {
        const tone = riskBand(attempt.risk_score);
        return (
          <li key={attempt.id}>
            <Link
              href={`/teacher/results/${attempt.id}`}
              className="flex items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50"
            >
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {attempt.student?.full_name ?? attempt.student?.email ?? "Unknown student"}
              </span>
              <span className="text-sm tabular-nums text-muted-foreground">
                {percentage(attempt.score, attempt.total_marks) ?? "—"}%
              </span>
              <span
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap",
                  tone.className,
                )}
              >
                {tone.label}
                {attempt.risk_score !== null && ` · ${attempt.risk_score}`}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

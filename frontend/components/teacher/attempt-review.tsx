"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Bot, FileText, ShieldCheck } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { SegmentedTabPanel, SegmentedTabs } from "@/components/shared/segmented-tabs";
import { AttemptDecisionForm } from "@/components/teacher/attempt-decision-form";
import { EvidenceGallery } from "@/components/teacher/evidence-gallery";
import {
  DECISION_LABELS,
  DECISION_STYLES,
  percentage,
  riskBand,
  type AttemptReview,
  type EvidenceEvent,
  type ProctoringEventRow,
  type ProctoringReportRow,
  type ResultRow,
} from "@/lib/types/teacher";
import { cn, formatDateTime } from "@/lib/utils";

const EVENT_LABELS: Record<string, string> = {
  PHONE_DETECTED: "Phone detected",
  BOOK_DETECTED: "Book or notes detected",
  MULTIPLE_FACE_DETECTED: "More than one person detected",
  FACE_ABSENT: "Face not visible",
  LOOKING_AWAY: "Looking away from the screen",
  TAB_SWITCH: "Switched away from the exam tab",
  FULLSCREEN_EXIT: "Left fullscreen",
  CAMERA_DISABLED: "Camera stopped",
};

/** What a detection means, and — as importantly — what else could cause it. */
const EVENT_NOTES: Record<string, string> = {
  PHONE_DETECTED:
    "An object classified as a phone appeared in frame. Remote controls, calculators and dark rectangular objects are common false positives.",
  BOOK_DETECTED:
    "An object classified as a book or notes appeared in frame. Permitted materials and closed laptops can trigger this.",
  MULTIPLE_FACE_DETECTED:
    "More than one person was visible. Someone passing behind the candidate produces this as readily as someone assisting them.",
  FACE_ABSENT:
    "No face was detected for a sustained period. A camera fault, a dropped stream or poor lighting produce the same signal as leaving the seat.",
  LOOKING_AWAY:
    "Head pose was outside the configured limits for a sustained period. Reading a question on a second monitor, or simply looking down to think, can produce this.",
  TAB_SWITCH:
    "The browser reported the exam tab losing focus. Notifications and system dialogs can cause this without the candidate acting.",
  FULLSCREEN_EXIT: "The exam left fullscreen. Some system dialogs force this.",
  CAMERA_DISABLED:
    "The camera stream stopped. A revoked permission, an unplugged device or a browser fault all produce this.",
};

type TabId = "overview" | "timeline" | "violations" | "evidence" | "summary" | "decision";

/**
 * The review surface for one attempt.
 *
 * Split into tabs because the six things a teacher needs here answer different
 * questions and compete for the same screen: the marks, the sequence of
 * events, what each detection actually means, what evidence exists, what the
 * model wrote, and the decision itself. Stacking all six vertically buried the
 * decision — the one action the page exists for — below several screens of
 * detail.
 *
 * Tab state is local and deliberately not in the URL: this is a reading view,
 * and a teacher moving between tabs is not navigating.
 */
export function AttemptReview({
  attempt,
  report,
  events,
  evidence,
  review,
  reviewerName,
}: {
  attempt: ResultRow;
  report: ProctoringReportRow | null;
  events: ProctoringEventRow[];
  /** Events joined to their stored frames. Empty when none were captured. */
  evidence: EvidenceEvent[];
  review: AttemptReview | null;
  reviewerName: string | null;
}) {
  const [tab, setTab] = useState<TabId>("overview");

  const grouped = useMemo(() => {
    const map = new Map<string, ProctoringEventRow[]>();
    for (const event of events) {
      const list = map.get(event.kind);
      if (list) list.push(event);
      else map.set(event.kind, [event]);
    }
    // Most frequent first: that is the order a teacher scans in.
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [events]);

  // The number of stored FRAMES, not events — that is what the tab offers.
  const evidenceCount = evidence.reduce((sum, event) => sum + event.evidence.length, 0);

  const tabs = [
    { id: "overview" as const, label: "Overview" },
    { id: "timeline" as const, label: "Timeline", count: events.length },
    { id: "violations" as const, label: "Violations", count: grouped.length },
    { id: "evidence" as const, label: "Evidence", count: evidenceCount },
    { id: "summary" as const, label: "AI summary" },
    { id: "decision" as const, label: "Decision" },
  ];

  return (
    <div className="flex flex-col gap-5">
      <SegmentedTabs tabs={tabs} value={tab} onChange={setTab} aria-label="Attempt review" />

      {tab === "overview" && (
        <SegmentedTabPanel id="overview">
          <Overview attempt={attempt} report={report} events={events} review={review} />
        </SegmentedTabPanel>
      )}

      {tab === "timeline" && (
        <SegmentedTabPanel id="timeline">
          <Timeline attempt={attempt} events={events} evidence={evidence} />
        </SegmentedTabPanel>
      )}

      {tab === "violations" && (
        <SegmentedTabPanel id="violations">
          <Violations grouped={grouped} />
        </SegmentedTabPanel>
      )}

      {tab === "evidence" && (
        <SegmentedTabPanel id="evidence">
          <EvidenceGallery events={evidence} />
        </SegmentedTabPanel>
      )}

      {tab === "summary" && (
        <SegmentedTabPanel id="summary">
          <AiSummary report={report} />
        </SegmentedTabPanel>
      )}

      {tab === "decision" && (
        <SegmentedTabPanel id="decision">
          <AttemptDecisionForm
            attemptId={attempt.id}
            studentName={attempt.student?.full_name ?? attempt.student?.email ?? "this student"}
            status={attempt.status}
            review={review}
            reviewerName={reviewerName}
          />
        </SegmentedTabPanel>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------

function Overview({
  attempt,
  report,
  events,
  review,
}: {
  attempt: ResultRow;
  report: ProctoringReportRow | null;
  events: ProctoringEventRow[];
  review: AttemptReview | null;
}) {
  const risk = report?.risk_score ?? attempt.risk_score;
  const tone = riskBand(risk);
  const pct = percentage(attempt.score, attempt.total_marks);

  const durationMinutes =
    attempt.submitted_at && attempt.started_at
      ? Math.max(
          0,
          Math.round(
            (new Date(attempt.submitted_at).getTime() -
              new Date(attempt.started_at).getTime()) /
              60_000,
          ),
        )
      : null;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3">
        <div className="flex flex-col gap-1 bg-card p-4">
          <span className="text-xs text-muted-foreground">Score</span>
          <span className="text-2xl font-semibold tabular-nums">
            {pct === null ? "—" : `${pct}%`}
          </span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {attempt.score ?? "—"} / {attempt.total_marks ?? "—"} marks
          </span>
        </div>
        <div className="flex flex-col gap-1 bg-card p-4">
          <span className="text-xs text-muted-foreground">Review priority</span>
          <span className="text-2xl font-semibold tabular-nums">
            {risk === null ? "—" : `${risk}/100`}
          </span>
          <span
            className={cn("w-fit rounded-full px-2 py-0.5 text-xs font-medium", tone.className)}
          >
            {tone.label}
          </span>
        </div>
        <div className="flex flex-col gap-1 bg-card p-4">
          <span className="text-xs text-muted-foreground">Decision</span>
          {review ? (
            <>
              <span
                className={cn(
                  "mt-1 w-fit rounded-full px-2.5 py-1 text-sm font-medium",
                  DECISION_STYLES[review.decision],
                )}
              >
                {DECISION_LABELS[review.decision]}
              </span>
              <span className="text-xs text-muted-foreground">
                {formatDateTime(review.decided_at)}
              </span>
            </>
          ) : (
            <>
              <span className="text-2xl font-semibold text-muted-foreground">—</span>
              <span className="text-xs text-muted-foreground">Not yet reviewed</span>
            </>
          )}
        </div>
      </div>

      <dl className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Started" value={formatDateTime(attempt.started_at)} />
        <Fact label="Submitted" value={formatDateTime(attempt.submitted_at)} />
        <Fact
          label="Time taken"
          value={durationMinutes === null ? "—" : `${durationMinutes} min`}
        />
        <Fact label="Recorded events" value={String(events.length)} />
      </dl>

      <div className="overflow-hidden rounded-lg border border-border">
        <div className="border-b border-border bg-muted/40 px-4 py-2.5">
          <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Detection counts
          </h3>
        </div>
        <dl className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Tab switches", attempt.tab_violations],
            ["Phone", attempt.phone_detections],
            ["Book / notes", attempt.book_detections],
            ["Multiple people", attempt.multiple_face_detections],
            ["Looking away", attempt.looking_away_events],
            ["Face absent", attempt.face_absent_events],
          ].map(([label, value]) => (
            <div key={label as string} className="flex flex-col gap-0.5 bg-card p-3.5">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd
                className={cn(
                  "text-lg font-semibold tabular-nums",
                  (value as number) === 0 && "text-muted-foreground",
                )}
              >
                {value as number}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <Caveat />
    </div>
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

/** Repeated on several tabs, because each is read on its own. */
function Caveat() {
  return (
    <p className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
      <AlertTriangle
        className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400"
        aria-hidden
      />
      <span className="text-pretty">
        These are automated detections, not findings. Every detector has a false-positive rate,
        and the priority score ranks attempts for your attention rather than measuring whether
        any rule was broken. The judgement is yours.
      </span>
    </p>
  );
}

// ---------------------------------------------------------------------
// Timeline
// ---------------------------------------------------------------------

/**
 * The attempt as a sequence, built from the real recorded timestamps — the
 * start, each event's occurred_at, and the submission. Nothing here is
 * inferred or spaced evenly; the offsets are the actual clock times.
 */
function Timeline({
  attempt,
  events,
  evidence,
}: {
  attempt: ResultRow;
  events: ProctoringEventRow[];
  evidence: EvidenceEvent[];
}) {
  const start = new Date(attempt.started_at).getTime();

  function offset(iso: string): string {
    const seconds = Math.max(0, Math.round((new Date(iso).getTime() - start) / 1000));
    return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  }

  // Prefer the evidence RPC as the source: it carries the same events plus
  // their images, so a teacher can see a detection and what it looked like in
  // one place. Falls back to the plain event list when that read returned
  // nothing — migration 026 not applied yet, most likely — so the timeline
  // never goes blank just because images are unavailable.
  const source: {
    kind: string;
    occurred_at: string;
    duration_seconds: number | null;
    confidence: number | null;
    severity: string | null;
    thumbnail: string | null;
    imageCount: number;
  }[] =
    evidence.length > 0
      ? evidence.map((event) => ({
          kind: event.kind,
          occurred_at: event.occurred_at,
          duration_seconds: event.duration_seconds,
          confidence: event.confidence,
          severity: event.severity,
          thumbnail: event.evidence.find((i) => i.url)?.url ?? null,
          imageCount: event.evidence.length,
        }))
      : events.map((event) => ({
          kind: event.kind,
          occurred_at: event.occurred_at,
          duration_seconds: event.duration_seconds,
          confidence: event.confidence,
          severity: event.severity,
          thumbnail: null,
          imageCount: 0,
        }));

  const entries: {
    at: string;
    offset: string;
    label: string;
    detail?: string;
    tone: "neutral" | "warn" | "bad";
    thumbnail?: string | null;
    imageCount?: number;
  }[] = [
    {
      at: attempt.started_at,
      offset: "00:00",
      label: "Attempt started",
      tone: "neutral",
    },
    ...source.map((event) => ({
      at: event.occurred_at,
      offset: offset(event.occurred_at),
      label: EVENT_LABELS[event.kind] ?? event.kind,
      detail: [
        event.duration_seconds !== null ? `${event.duration_seconds.toFixed(1)}s` : null,
        event.confidence !== null ? `${Math.round(event.confidence * 100)}% confidence` : null,
      ]
        .filter(Boolean)
        .join(" · "),
      tone: (event.severity === "HIGH" ? "bad" : "warn") as "warn" | "bad",
      thumbnail: event.thumbnail,
      imageCount: event.imageCount,
    })),
  ];

  if (attempt.submitted_at) {
    entries.push({
      at: attempt.submitted_at,
      offset: offset(attempt.submitted_at),
      label: attempt.status === "AUTO_SUBMITTED" ? "Auto-submitted at the deadline" : "Submitted",
      tone: "neutral",
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <ol className="relative flex flex-col gap-0 border-l border-border pl-0">
        {entries.map((entry, index) => (
          <li
            key={`${entry.at}-${index}`}
            className="relative flex items-start gap-4 pb-5 pl-6 last:pb-0"
          >
            <span
              aria-hidden
              className={cn(
                "absolute -left-[5px] top-1.5 size-2.5 rounded-full ring-4 ring-background",
                entry.tone === "bad" && "bg-destructive",
                entry.tone === "warn" && "bg-amber-500",
                entry.tone === "neutral" && "bg-muted-foreground",
              )}
            />
            <span className="w-12 shrink-0 pt-0.5 font-mono text-xs tabular-nums text-muted-foreground">
              {entry.offset}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm font-medium text-pretty">{entry.label}</span>
              <span className="text-xs text-muted-foreground">
                {formatDateTime(entry.at)}
                {entry.detail && ` · ${entry.detail}`}
                {entry.imageCount ? ` · ${entry.imageCount} frame${entry.imageCount === 1 ? "" : "s"}` : ""}
              </span>
            </div>
            {entry.thumbnail && (
              // Signed URL on a private bucket, minutes from expiry — nothing
              // for next/image to cache, so a plain img avoids a pointless
              // proxy hop for a photograph of a student.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={entry.thumbnail}
                alt={`Frame captured when ${entry.label.toLowerCase()}`}
                loading="lazy"
                className="hidden h-14 w-24 shrink-0 rounded-md border border-border bg-muted object-cover sm:block"
              />
            )}
          </li>
        ))}
      </ol>

      {source.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No proctoring events were recorded between the start and the submission.
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Violations
// ---------------------------------------------------------------------

function Violations({ grouped }: { grouped: [string, ProctoringEventRow[]][] }) {
  if (grouped.length === 0) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="No violations recorded"
        description="No detector fired for long enough to open an event during this attempt."
        variant="block"
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {grouped.map(([kind, list]) => {
        const durations = list
          .map((e) => e.duration_seconds)
          .filter((d): d is number => d !== null);
        const longest = durations.length ? Math.max(...durations) : null;
        const confidences = list.map((e) => e.confidence).filter((c): c is number => c !== null);
        const avgConfidence = confidences.length
          ? Math.round((confidences.reduce((a, b) => a + b, 0) / confidences.length) * 100)
          : null;

        return (
          <section key={kind} className="overflow-hidden rounded-lg border border-border">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-3">
              <h3 className="text-sm font-semibold">{EVENT_LABELS[kind] ?? kind}</h3>
              <span className="text-xs text-muted-foreground tabular-nums">
                {list.length} {list.length === 1 ? "event" : "events"}
                {longest !== null && ` · longest ${longest.toFixed(1)}s`}
                {avgConfidence !== null && ` · avg ${avgConfidence}% confidence`}
              </span>
            </header>

            {EVENT_NOTES[kind] && (
              <p className="border-b border-border px-4 py-3 text-sm text-muted-foreground text-pretty">
                {EVENT_NOTES[kind]}
              </p>
            )}

            <ul className="divide-y divide-border">
              {list.map((event, index) => (
                <li
                  key={`${event.occurred_at}-${index}`}
                  className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm"
                >
                  <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">
                    {formatDateTime(event.occurred_at)}
                  </span>
                  <span className="flex-1" />
                  {event.duration_seconds !== null && (
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {event.duration_seconds.toFixed(1)}s
                    </span>
                  )}
                  {event.confidence !== null && (
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {Math.round(event.confidence * 100)}%
                    </span>
                  )}
                  {event.severity && (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-medium",
                        event.severity === "HIGH"
                          ? "bg-destructive/12 text-destructive"
                          : event.severity === "MEDIUM"
                            ? "bg-amber-500/12 text-amber-700 dark:text-amber-400"
                            : "bg-muted text-muted-foreground",
                      )}
                    >
                      {event.severity.toLowerCase()}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <Caveat />
    </div>
  );
}

// ---------------------------------------------------------------------
// AI summary
// ---------------------------------------------------------------------

function AiSummary({ report }: { report: ProctoringReportRow | null }) {
  if (!report) {
    return (
      <EmptyState
        icon={FileText}
        title="No proctoring report"
        description="A report is generated automatically when a proctored attempt is submitted. If this attempt was not proctored, there is nothing to report."
        variant="block"
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-border p-5">
        <p className="max-w-2xl text-sm text-pretty">{report.summary}</p>
        <span className="flex shrink-0 flex-col items-end gap-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            {report.ai_generated ? (
              <>
                <Bot className="size-3.5" aria-hidden />
                Written by {report.model ?? "a language model"}
              </>
            ) : (
              <>
                <ShieldCheck className="size-3.5" aria-hidden />
                Generated without a language model
              </>
            )}
          </span>
          <span>{formatDateTime(report.generated_at)}</span>
        </span>
      </div>

      <article className="rounded-lg border border-border p-5 sm:p-6">
        {/* Preformatted rather than parsed Markdown: the report's own headings
            read fine as plain text, and a Markdown renderer would be a
            dependency for one surface. */}
        <div className="text-sm leading-relaxed whitespace-pre-wrap text-pretty">
          {report.body}
        </div>
      </article>

      <p className="text-xs text-muted-foreground text-pretty">
        The model was given only the recorded events, counts and settings shown on the other
        tabs. It has no access to the database, the candidate&apos;s answers, or any other
        attempt.
      </p>

      <Caveat />
    </div>
  );
}

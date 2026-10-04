"use client";

import { useMemo, useState } from "react";
import { Bot, FileText, Info, ShieldCheck } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { SegmentedTabPanel, SegmentedTabs } from "@/components/shared/segmented-tabs";
import { AttemptDecisionForm } from "@/components/teacher/attempt-decision-form";
import { EvidenceGallery } from "@/components/teacher/evidence-gallery";
import { EVENT_NOTES, eventIcon, eventLabel, severityStyle } from "@/lib/proctoring-events";
import {
  DECISION_LABELS,
  DECISION_TEXT_STYLES,
  percentage,
  riskBand,
  type AttemptReview,
  type EvidenceEvent,
  type ProctoringEventRow,
  type ProctoringReportRow,
  type ResultRow,
} from "@/lib/types/teacher";
import { cn, formatDateTime } from "@/lib/utils";

type TabId = "overview" | "timeline" | "violations" | "evidence" | "summary" | "decision";

/** One shared entrance, offset per element, never long enough to wait through. */
const ENTER =
  "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-300 motion-safe:fill-mode-backwards";

function stagger(index: number, step = 60) {
  return { animationDelay: `${index * step}ms` };
}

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
 * Within a tab the rule is that a border has to earn its place. The result is
 * the only thing on this page given a raised surface of its own; everything
 * else is grouped by a heading, a hairline and whitespace. An earlier version
 * wrapped each block in its own bordered box, which made the score, the
 * timestamps, the detection counts and the disclaimer look like four things of
 * equal importance when only one of them is the answer to "how did this go".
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
    <div className="flex flex-col gap-6">
      <SegmentedTabs tabs={tabs} value={tab} onChange={setTab} aria-label="Attempt review" />

      {/* Keyed on the tab so the panel replays its entrance on every switch.
          Short and small: this fires on each tab press, and anything longer
          reads as lag rather than as a transition. */}
      <div
        key={tab}
        className="motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 motion-safe:duration-200"
      >
        <SegmentedTabPanel id={tab}>
          {tab === "overview" && (
            <Overview attempt={attempt} report={report} events={events} review={review} />
          )}

          {tab === "timeline" && (
            <Timeline attempt={attempt} events={events} evidence={evidence} />
          )}

          {tab === "violations" && <Violations grouped={grouped} />}

          {tab === "evidence" && <EvidenceGallery events={evidence} />}

          {tab === "summary" && <AiSummary report={report} />}

          {tab === "decision" && (
            <AttemptDecisionForm
              attemptId={attempt.id}
              studentName={attempt.student?.full_name ?? attempt.student?.email ?? "this student"}
              status={attempt.status}
              review={review}
              reviewerName={reviewerName}
            />
          )}
        </SegmentedTabPanel>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------

/**
 * Read top to bottom it is one argument: here is the result, here is how the
 * attempt ran, here is what the detectors saw, and here is what none of that
 * proves.
 */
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
  const durationMinutes =
    attempt.submitted_at && attempt.started_at
      ? Math.max(
          0,
          Math.round(
            (new Date(attempt.submitted_at).getTime() - new Date(attempt.started_at).getTime()) /
              60_000,
          ),
        )
      : null;

  return (
    <div className="flex flex-col gap-8">
      <div style={stagger(0)} className={ENTER}>
        <ResultHero attempt={attempt} report={report} review={review} />
      </div>

      <section style={stagger(1)} className={cn("flex flex-col gap-4", ENTER)}>
        <SectionLabel>Attempt details</SectionLabel>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-y border-border/70 py-5 lg:grid-cols-4 lg:divide-x lg:divide-border/70 lg:gap-x-0 lg:py-4">
          <Fact label="Started" value={formatDateTime(attempt.started_at)} />
          <Fact label="Submitted" value={formatDateTime(attempt.submitted_at)} />
          <Fact
            label="Time taken"
            value={durationMinutes === null ? "—" : `${durationMinutes} min`}
          />
          <Fact label="Recorded events" value={String(events.length)} />
        </dl>
      </section>

      <section style={stagger(2)} className={cn("flex flex-col gap-4", ENTER)}>
        <ProctoringSignals attempt={attempt} />
      </section>

      <div style={stagger(3)} className={ENTER}>
        <ReviewNotice />
      </div>
    </div>
  );
}

/**
 * The outcome, in the order a teacher asks for it: what did they score, was a
 * judgement recorded, and how hard did the system think this one was worth
 * looking at.
 *
 * The score column is wider and set larger than the other two because it is
 * the thing most attempts are opened for. The priority column is last and
 * quietest on purpose — it ranks attention, it does not describe a result.
 */
function ResultHero({
  attempt,
  report,
  review,
}: {
  attempt: ResultRow;
  report: ProctoringReportRow | null;
  review: AttemptReview | null;
}) {
  const risk = report?.risk_score ?? attempt.risk_score;
  const band = riskBand(risk);
  const pct = percentage(attempt.score, attempt.total_marks);

  // The solid counterpart to riskBand's tinted pill, for the meter track.
  const METER: Record<typeof band.label, string> = {
    High: "bg-destructive",
    Medium: "bg-amber-500",
    Low: "bg-sky-500",
    None: "bg-emerald-500",
    "Not scored": "bg-muted-foreground/40",
  };

  return (
    <div className="grid overflow-hidden rounded-xl border border-border/70 bg-card shadow-raised divide-y divide-border/70 sm:grid-cols-[1.25fr_1fr_1fr] sm:divide-x sm:divide-y-0">
      <div className="flex flex-col gap-1 p-5 sm:p-6">
        <SectionLabel>Score</SectionLabel>
        <p className="text-[2.5rem] leading-none font-semibold tracking-[-0.02em] tabular-nums">
          {pct === null ? "—" : `${pct}%`}
        </p>
        <p className="text-sm text-muted-foreground tabular-nums">
          {attempt.score ?? "—"} / {attempt.total_marks ?? "—"} marks
        </p>
      </div>

      <div className="flex flex-col gap-1 p-5 sm:p-6">
        <SectionLabel>Decision</SectionLabel>
        {review ? (
          <>
            <p
              className={cn(
                "text-2xl leading-tight font-semibold tracking-tight",
                DECISION_TEXT_STYLES[review.decision],
              )}
            >
              {DECISION_LABELS[review.decision]}
            </p>
            <p className="text-sm text-muted-foreground">
              Recorded {formatDateTime(review.decided_at)}
            </p>
          </>
        ) : (
          <>
            <p className="text-2xl leading-tight font-semibold tracking-tight text-muted-foreground">
              Not reviewed
            </p>
            <p className="text-sm text-muted-foreground">No judgement recorded yet.</p>
          </>
        )}
      </div>

      <div className="flex flex-col gap-1 p-5 sm:p-6">
        <SectionLabel>Review priority</SectionLabel>
        <p className="flex items-baseline gap-2">
          <span className="text-2xl leading-tight font-semibold tracking-tight tabular-nums">
            {risk === null ? "—" : risk}
          </span>
          {risk !== null && <span className="text-sm text-muted-foreground">/ 100</span>}
          <span
            className={cn(
              "ml-auto rounded-full px-2 py-0.5 text-xs font-medium",
              band.className,
            )}
          >
            {band.label}
          </span>
        </p>
        {/* A track rather than a number alone: the score is only meaningful
            against its range, and the range is fixed at 0–100. */}
        <span
          aria-hidden
          className="mt-2 block h-1 w-full overflow-hidden rounded-full bg-muted"
        >
          <span
            className={cn(
              "block h-full rounded-full transition-[width] duration-(--duration-slow) ease-(--ease-entrance) motion-reduce:transition-none",
              METER[band.label],
            )}
            style={{ width: `${risk ?? 0}%` }}
          />
        </span>
      </div>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
      {children}
    </span>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 lg:px-5 lg:first:pl-0 lg:last:pr-0">
      <dt className="text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="text-sm font-medium text-pretty">{value}</dd>
    </div>
  );
}

/**
 * The six per-attempt counters, as figures rather than as a table.
 *
 * A counter at zero is information too — it says the detector ran and saw
 * nothing — so nothing is hidden. It is just set quietly, which leaves the
 * non-zero ones as the only things with contrast in the row.
 */
function ProctoringSignals({ attempt }: { attempt: ResultRow }) {
  const signals = [
    { kind: "TAB_SWITCH", label: "Tab switches", value: attempt.tab_violations },
    { kind: "PHONE_DETECTED", label: "Phone", value: attempt.phone_detections },
    { kind: "BOOK_DETECTED", label: "Book / notes", value: attempt.book_detections },
    {
      kind: "MULTIPLE_FACE_DETECTED",
      label: "Multiple people",
      value: attempt.multiple_face_detections,
    },
    { kind: "LOOKING_AWAY", label: "Looking away", value: attempt.looking_away_events },
    { kind: "FACE_ABSENT", label: "Face absent", value: attempt.face_absent_events },
  ];

  const fired = signals.filter((signal) => signal.value > 0).length;

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <SectionLabel>Proctoring signals</SectionLabel>
        <span className="text-xs text-muted-foreground tabular-nums">
          {fired} of {signals.length} detectors recorded activity
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {signals.map((signal, index) => {
          const Icon = eventIcon(signal.kind);
          const active = signal.value > 0;
          return (
            <div
              key={signal.kind}
              style={stagger(index, 35)}
              className={cn(
                "flex flex-col gap-2 rounded-lg p-3.5 transition-colors duration-(--duration-base)",
                active ? "bg-muted/60" : "bg-muted/25",
                ENTER,
              )}
            >
              <dt className="flex items-center gap-2">
                <Icon
                  className={cn(
                    "size-3.5 shrink-0",
                    active ? "text-foreground" : "text-muted-foreground/60",
                  )}
                  strokeWidth={1.75}
                  aria-hidden
                />
                <span className="truncate text-xs text-muted-foreground">{signal.label}</span>
              </dt>
              <dd
                className={cn(
                  "text-xl leading-none font-semibold tabular-nums",
                  !active && "text-muted-foreground/50",
                )}
              >
                {signal.value}
              </dd>
            </div>
          );
        })}
      </dl>
    </>
  );
}

/**
 * The disclaimer, repeated on the tabs where a conclusion could be drawn —
 * each is read on its own, and it is the most important sentence on the page.
 *
 * It was a filled amber panel, which made a standing caveat look like an
 * incident. It is a rule and a line of text now: still unmissable in position,
 * no longer competing with the detections it qualifies.
 */
function ReviewNotice() {
  return (
    <div className="flex items-start gap-3 border-l-2 border-amber-500/60 py-1 pl-4">
      <Info
        className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400"
        strokeWidth={1.75}
        aria-hidden
      />
      <p className="max-w-prose text-sm leading-relaxed text-muted-foreground text-pretty">
        These are automated detections, not findings. Every detector has a false-positive rate,
        and the priority score ranks attempts for your attention rather than measuring whether
        any rule was broken. The judgement is yours.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------
// Timeline
// ---------------------------------------------------------------------

/**
 * The attempt as a sequence, built from the real recorded timestamps — the
 * start, each event's occurred_at, and the submission. Nothing here is
 * inferred or spaced evenly; the offsets are the actual clock times.
 *
 * The elapsed offset leads each row rather than the wall-clock time. Reviewing
 * an attempt is reasoning about what happened four minutes in, not about what
 * happened at 16:44 — the absolute time is still there, one line down.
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
    kind: string | null;
    detail?: string;
    tone: "bookend" | "warn" | "bad";
    thumbnail?: string | null;
    imageCount?: number;
  }[] = [
    {
      at: attempt.started_at,
      offset: "00:00",
      label: "Attempt started",
      kind: null,
      tone: "bookend",
    },
    ...source.map((event) => ({
      at: event.occurred_at,
      offset: offset(event.occurred_at),
      label: eventLabel(event.kind),
      kind: event.kind,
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
      kind: null,
      tone: "bookend",
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-col">
        {entries.map((entry, index) => {
          const Icon = entry.kind ? eventIcon(entry.kind) : null;
          return (
            <li
              key={`${entry.at}-${index}`}
              style={stagger(Math.min(index, 14), 35)}
              className={cn("group flex gap-3 sm:gap-4", ENTER)}
            >
              <span className="w-11 shrink-0 pt-0.5 text-right font-mono text-xs tabular-nums text-muted-foreground">
                {entry.offset}
              </span>

              {/* The rail is drawn per row and hidden on the last one, so the
                  line always stops at the final marker instead of trailing
                  past it. The row's spacing lives on the content below rather
                  than on the <li>: padding on the list item ends the rail at
                  the padding edge, leaving the segment short of the next
                  marker. */}
              <span aria-hidden className="relative flex w-2.5 shrink-0 justify-center">
                <span className="absolute top-4 bottom-0 left-1/2 w-px -translate-x-1/2 bg-border group-last:hidden" />
                <span
                  className={cn(
                    "absolute top-1 size-2.5 rounded-full ring-4 ring-background",
                    entry.tone === "bad" && "bg-destructive",
                    entry.tone === "warn" && "bg-amber-500",
                    entry.tone === "bookend" && "border border-border bg-background",
                  )}
                />
              </span>

              <div className="flex min-w-0 flex-1 items-start justify-between gap-4 pb-6 group-last:pb-0">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="flex items-center gap-2 text-sm font-medium text-pretty">
                    {Icon && (
                      <Icon
                        className="size-3.5 shrink-0 text-muted-foreground"
                        strokeWidth={1.75}
                        aria-hidden
                      />
                    )}
                    {entry.label}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(entry.at)}
                    {entry.detail && ` · ${entry.detail}`}
                    {entry.imageCount
                      ? ` · ${entry.imageCount} frame${entry.imageCount === 1 ? "" : "s"}`
                      : ""}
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
                    className="hidden h-14 w-24 shrink-0 rounded-md border border-border bg-muted object-cover transition-colors duration-(--duration-base) group-hover:border-primary/40 sm:block"
                  />
                )}
              </div>
            </li>
          );
        })}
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

/**
 * One block per detection kind, separated by a hairline rather than boxed.
 *
 * Each block answers the same four questions in the same order — what fired,
 * how often and how strongly, what else could have caused it, and then every
 * occurrence — so a teacher reading their second block already knows where to
 * look.
 */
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
    <div className="flex flex-col gap-8">
      <div className="flex flex-col divide-y divide-border/70">
        {grouped.map(([kind, list], index) => {
          const Icon = eventIcon(kind);
          const durations = list
            .map((e) => e.duration_seconds)
            .filter((d): d is number => d !== null);
          const longest = durations.length ? Math.max(...durations) : null;
          const confidences = list.map((e) => e.confidence).filter((c): c is number => c !== null);
          const avgConfidence = confidences.length
            ? Math.round((confidences.reduce((a, b) => a + b, 0) / confidences.length) * 100)
            : null;

          return (
            <section
              key={kind}
              style={stagger(index, 50)}
              className={cn("flex flex-col gap-3 py-6 first:pt-0 last:pb-0", ENTER)}
            >
              <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
                <h3 className="flex items-center gap-2.5 text-sm font-semibold">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Icon className="size-3.5" strokeWidth={1.75} aria-hidden />
                  </span>
                  {eventLabel(kind)}
                </h3>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {list.length} {list.length === 1 ? "event" : "events"}
                  {longest !== null && ` · longest ${longest.toFixed(1)}s`}
                  {avgConfidence !== null && ` · avg ${avgConfidence}% confidence`}
                </span>
              </header>

              {EVENT_NOTES[kind] && (
                <p className="max-w-prose text-sm leading-relaxed text-muted-foreground text-pretty">
                  {EVENT_NOTES[kind]}
                </p>
              )}

              <div className="overflow-x-auto">
                <table className="w-full min-w-[22rem] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-border/70">
                      <Th>When</Th>
                      <Th className="text-right">Duration</Th>
                      <Th className="hidden text-right sm:table-cell">Confidence</Th>
                      <Th className="text-right">Severity</Th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {list.map((event, eventIndex) => (
                      <tr
                        key={`${event.occurred_at}-${eventIndex}`}
                        className="transition-colors duration-(--duration-fast) hover:bg-muted/40"
                      >
                        <td className="py-2.5 pr-3">
                          <EventWhen
                            at={event.occurred_at}
                            durationSeconds={event.duration_seconds}
                          />
                        </td>
                        <td className="py-2.5 pr-3 text-right text-xs tabular-nums text-muted-foreground">
                          {event.duration_seconds === null
                            ? "—"
                            : `${event.duration_seconds.toFixed(1)}s`}
                        </td>
                        <td className="hidden py-2.5 pr-3 text-right text-xs tabular-nums text-muted-foreground sm:table-cell">
                          {event.confidence === null
                            ? "—"
                            : `${Math.round(event.confidence * 100)}%`}
                        </td>
                        <td className="py-2.5 text-right">
                          {event.severity ? (
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-xs font-medium",
                                severityStyle(event.severity),
                              )}
                            >
                              {event.severity.toLowerCase()}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>

      <ReviewNotice />
    </div>
  );
}

/**
 * When an event ran, as a range: "20:26:14 → 20:26:16".
 *
 * Seconds matter here in a way they do nowhere else in the product. A phone
 * detection can last 1.6 seconds, and the shared formatDateTime rounds to the
 * minute — which told a teacher the event happened sometime inside a
 * sixty-second window and left them to find it. The end is derived from the
 * measured duration rather than stored alongside it, so the start, the end and
 * the duration can never contradict each other.
 */
function EventWhen({
  at,
  durationSeconds,
}: {
  at: string;
  durationSeconds: number | null;
}) {
  const start = new Date(at);
  const end =
    durationSeconds === null ? null : new Date(start.getTime() + durationSeconds * 1000);

  const clock = (date: Date) =>
    date.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

  return (
    <div className="flex flex-col gap-0.5">
      <span className="font-mono text-xs whitespace-nowrap">
        {clock(start)}
        {end && (
          <>
            <span className="px-1 text-muted-foreground/60">&rarr;</span>
            {clock(end)}
          </>
        )}
      </span>
      <span className="text-[11px] whitespace-nowrap text-muted-foreground">
        {start.toLocaleDateString(undefined, {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })}
      </span>
    </div>
  );
}

function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th
      scope="col"
      className={cn(
        "pb-2 text-left text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase",
        className,
      )}
    >
      {children}
    </th>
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
    <div className="flex max-w-3xl flex-col gap-8">
      {/* The lede and its provenance. Who wrote it belongs next to what it
          says, not in a footnote — whether a language model was involved
          changes how the paragraph should be read. */}
      <div style={stagger(0)} className={cn("flex flex-col gap-3", ENTER)}>
        <p className="text-base leading-relaxed text-pretty sm:text-lg">{report.summary}</p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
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
          <span aria-hidden>·</span>
          <span>{formatDateTime(report.generated_at)}</span>
        </p>
      </div>

      <article style={stagger(1)} className={cn("border-t border-border/70 pt-6", ENTER)}>
        {/* Preformatted rather than parsed Markdown: the report's own headings
            read fine as plain text, and a Markdown renderer would be a
            dependency for one surface. */}
        <div className="text-sm leading-relaxed whitespace-pre-wrap text-pretty">
          {report.body}
        </div>
      </article>

      <div style={stagger(2)} className={cn("flex flex-col gap-5", ENTER)}>
        <p className="text-xs leading-relaxed text-muted-foreground text-pretty">
          The model was given only the recorded events, counts and settings shown on the other
          tabs. It has no access to the database, the candidate&apos;s answers, or any other
          attempt.
        </p>
        <ReviewNotice />
      </div>
    </div>
  );
}

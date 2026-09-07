import { AlertTriangle, Bot, FileText, ShieldCheck } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { cn, formatDateTime } from "@/lib/utils";

export interface ProctoringReportRow {
  attempt_id: string;
  risk_score: number;
  summary: string;
  body: string;
  ai_generated: boolean;
  model: string | null;
  generated_at: string;
}

export interface ProctoringEventRow {
  kind: string;
  occurred_at: string;
  confidence: number | null;
  duration_seconds: number | null;
  severity: string | null;
}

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

function band(score: number): { label: string; className: string } {
  if (score >= 70) return { label: "High", className: "bg-destructive/12 text-destructive" };
  if (score >= 35) {
    return {
      label: "Medium",
      className: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
    };
  }
  if (score > 0) {
    return { label: "Low", className: "bg-sky-500/12 text-sky-700 dark:text-sky-400" };
  }
  return {
    label: "None",
    className: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  };
}

/**
 * The teacher's view of one attempt's proctoring.
 *
 * The framing here is deliberate and matches the report text itself: this is
 * review material, not evidence. The score is labelled "review priority"
 * everywhere it appears, and whether a language model wrote the prose is shown
 * plainly rather than left ambiguous.
 */
export function ProctoringReport({
  report,
  events,
}: {
  report: ProctoringReportRow | null;
  events: ProctoringEventRow[];
}) {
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

  const tone = band(report.risk_score);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-border bg-card p-5">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="text-xs tracking-wide text-muted-foreground uppercase">
              Review priority
            </span>
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap",
                tone.className,
              )}
            >
              {tone.label}
            </span>
          </div>
          <p className="text-3xl font-semibold tabular-nums">{report.risk_score}/100</p>
          <p className="max-w-xl text-sm text-muted-foreground text-pretty">{report.summary}</p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5 text-xs text-muted-foreground">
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
        </div>
      </div>

      {/* Stated up front rather than buried at the end of the prose. */}
      <p className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
        <AlertTriangle
          className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400"
          aria-hidden
        />
        <span className="text-pretty">
          These are automated detections, not findings. Every detector has a false-positive
          rate — a second person may be someone walking past, and a missing face may be a
          lighting or camera fault. The judgement is yours.
        </span>
      </p>

      <article className="rounded-lg border border-border bg-card p-5 sm:p-6">
        {/* Rendered as preformatted text rather than parsed Markdown: adding a
            Markdown renderer for one surface would be a dependency for very
            little, and the report's own headings read fine as plain text. */}
        <div className="text-sm leading-relaxed whitespace-pre-wrap text-pretty">
          {report.body}
        </div>
      </article>

      {events.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="border-b border-border bg-muted/40 px-4 py-2.5">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Recorded events ({events.length})
            </h3>
          </div>
          <ul className="divide-y divide-border">
            {events.map((event, index) => (
              <li
                key={`${event.kind}-${event.occurred_at}-${index}`}
                className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm"
              >
                <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">
                  {formatDateTime(event.occurred_at)}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {EVENT_LABELS[event.kind] ?? event.kind}
                </span>
                {event.duration_seconds !== null && (
                  <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                    {event.duration_seconds.toFixed(1)}s
                  </span>
                )}
                {event.confidence !== null && (
                  <span
                    className="text-xs whitespace-nowrap text-muted-foreground tabular-nums"
                    title="Detector confidence"
                  >
                    {Math.round(event.confidence * 100)}%
                  </span>
                )}
                {event.severity && (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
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
        </div>
      )}
    </div>
  );
}

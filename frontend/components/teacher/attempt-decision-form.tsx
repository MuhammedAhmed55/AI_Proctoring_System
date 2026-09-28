"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, Flag, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  DECISION_LABELS,
  DECISION_TEXT_STYLES,
  type AttemptDecision,
  type AttemptReview,
  type AttemptStatus,
} from "@/lib/types/teacher";
import { cn, formatDateTime } from "@/lib/utils";

const OPTIONS: {
  value: AttemptDecision;
  icon: typeof CheckCircle2;
  description: string;
}[] = [
  {
    value: "ACCEPTED",
    icon: CheckCircle2,
    description: "The attempt stands. Any detections were explained or judged immaterial.",
  },
  {
    value: "FLAGGED",
    icon: Flag,
    description: "Needs further investigation before the result is treated as final.",
  },
  {
    value: "REJECTED",
    icon: XCircle,
    description: "The attempt is not accepted. Follow your institution's process from here.",
  },
];

const MAX_COMMENTS = 4000;

/**
 * The examiner's decision.
 *
 * This is the only place in the product where a judgement about a student is
 * recorded, and it is deliberately a person's action: the proctoring pipeline
 * produces observations and a priority score, and neither is allowed to decide
 * anything. The comment field is where the reasoning goes, and it is stored
 * alongside the decision so the record explains itself later.
 *
 * Every save is written by teacher_record_decision(), which re-checks
 * ownership from auth.uid() and writes an audit-log entry in the same
 * transaction — so a decision cannot be recorded without a trace of who made
 * it.
 *
 * The three options are the one place on this page where a bordered card is
 * the right answer: they are a choice being made, not information being read,
 * and the selected one has to be obvious at a glance from across the row.
 */
export function AttemptDecisionForm({
  attemptId,
  studentName,
  status,
  review,
  reviewerName,
}: {
  attemptId: string;
  studentName: string;
  status: AttemptStatus;
  review: AttemptReview | null;
  reviewerName: string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [decision, setDecision] = useState<AttemptDecision | null>(review?.decision ?? null);
  const [comments, setComments] = useState(review?.comments ?? "");

  const submitted = status === "SUBMITTED" || status === "AUTO_SUBMITTED";
  const disabled = busy || isPending || !submitted;

  const unchanged =
    review !== null &&
    review.decision === decision &&
    (review.comments ?? "") === comments.trim();

  async function save() {
    if (!decision) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/teacher/attempts/${attemptId}/decision`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, comments: comments.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? "Something went wrong. Please try again.");
        return;
      }
      toast.success(
        review ? "Decision updated" : `Recorded: ${DECISION_LABELS[decision].toLowerCase()}`,
      );
      startTransition(() => router.refresh());
    } catch {
      toast.error("Network error. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!submitted) {
    return (
      <EmptyState
        icon={Clock}
        title="This attempt is still in progress"
        description="A decision can be recorded once it has been submitted."
        variant="block"
      />
    );
  }

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      {review && (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-l-2 border-border py-1 pl-4">
          <span className="text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
            Current decision
          </span>
          <span
            className={cn("text-sm font-semibold", DECISION_TEXT_STYLES[review.decision])}
          >
            {DECISION_LABELS[review.decision]}
          </span>
          <span className="text-sm text-muted-foreground">
            Recorded by {reviewerName ?? "a colleague"} on {formatDateTime(review.decided_at)}
          </span>
        </div>
      )}

      <fieldset className="flex flex-col gap-3" disabled={disabled}>
        <legend className="mb-1 text-sm font-semibold">
          Your decision on {studentName}&apos;s attempt
        </legend>
        <div role="radiogroup" aria-label="Decision" className="grid gap-3 sm:grid-cols-3">
          {OPTIONS.map((option) => {
            const Icon = option.icon;
            const active = decision === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={disabled}
                onClick={() => setDecision(option.value)}
                className={cn(
                  "flex h-full flex-col items-start gap-2 rounded-xl border p-4 text-left",
                  "transition-[border-color,background-color,box-shadow] duration-(--duration-base) ease-(--ease-entrance)",
                  "outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  "disabled:cursor-not-allowed disabled:opacity-60",
                  active
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "border-border/70 hover:border-primary/40 hover:bg-muted/40",
                )}
              >
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <Icon
                    className={cn("size-4", active ? "text-primary" : "text-muted-foreground")}
                    aria-hidden
                  />
                  {DECISION_LABELS[option.value]}
                </span>
                <span className="text-xs leading-relaxed text-muted-foreground text-pretty">
                  {option.description}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="decision-comments">Comments</Label>
        <textarea
          id="decision-comments"
          value={comments}
          maxLength={MAX_COMMENTS}
          disabled={disabled}
          onChange={(event) => setComments(event.target.value)}
          rows={5}
          placeholder="What you checked, what the student said, and why you decided as you did."
          className={cn(
            "w-full resize-y rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs transition-[color,box-shadow]",
            "placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
            "disabled:cursor-not-allowed disabled:opacity-60",
          )}
        />
        <p className="flex justify-between gap-4 text-xs text-muted-foreground">
          <span className="text-pretty">
            Stored with the decision and included in the printable report. Write it for someone
            reading this record months from now.
          </span>
          <span className="shrink-0 tabular-nums">
            {comments.length}/{MAX_COMMENTS}
          </span>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-border/70 pt-6">
        <Button onClick={save} disabled={disabled || !decision || unchanged}>
          {busy || isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {review ? "Update decision" : "Record decision"}
        </Button>
        {unchanged && review && (
          <span className="text-xs text-muted-foreground">No changes to save.</span>
        )}
      </div>
    </div>
  );
}

import { cn } from "@/lib/utils";
import type { AttemptStatus, EffectiveTestStatus } from "@/lib/types/teacher";

/**
 * Soft-tinted pill, matching StatusPill in the admin console so a status reads
 * the same everywhere in the product.
 */
const TEST_STYLES: Record<EffectiveTestStatus, { label: string; className: string }> = {
  DRAFT: { label: "Draft", className: "bg-muted text-muted-foreground" },
  SCHEDULED: {
    label: "Scheduled",
    className: "bg-sky-500/12 text-sky-700 dark:text-sky-400",
  },
  LIVE: {
    // The only status that changes on its own, so it gets a pulse.
    label: "Live",
    className: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  },
  COMPLETED: {
    label: "Completed",
    className: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
  },
};

export function TestStatusBadge({ status }: { status: EffectiveTestStatus }) {
  const style = TEST_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap",
        style.className,
      )}
    >
      {status === "LIVE" && (
        <span className="relative flex size-1.5" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-75" />
          <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
        </span>
      )}
      {style.label}
    </span>
  );
}

const ATTEMPT_STYLES: Record<AttemptStatus, { label: string; className: string }> = {
  IN_PROGRESS: {
    label: "In progress",
    className: "bg-sky-500/12 text-sky-700 dark:text-sky-400",
  },
  SUBMITTED: {
    label: "Submitted",
    className: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  },
  AUTO_SUBMITTED: {
    label: "Auto-submitted",
    className: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
  },
  ABANDONED: { label: "Abandoned", className: "bg-destructive/12 text-destructive" },
};

export function AttemptStatusBadge({ status }: { status: AttemptStatus }) {
  const style = ATTEMPT_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap",
        style.className,
      )}
    >
      {style.label}
    </span>
  );
}

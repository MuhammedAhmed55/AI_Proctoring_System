import { BellRing, CircleCheck, CircleX, Flag, MessageSquare } from "lucide-react";

import type { StudentNotification } from "@/lib/types/student";

/**
 * How each notification kind reads at a glance.
 *
 * A decision on an exam attempt is not the same news as a new test being
 * published, and a student scanning a list should be able to tell them apart
 * before reading a word. Kinds without an entry fall back to a plain unread
 * dot, so a new kind added to the enum degrades rather than crashing.
 *
 * Shared by the notifications page and the top bar's notification panel —
 * one icon per kind, defined once, so the two surfaces cannot disagree about
 * what a rejection looks like.
 */
export const KIND_STYLES: Partial<
  Record<
    StudentNotification["kind"],
    { icon: typeof BellRing; className: string; label: string }
  >
> = {
  TEST_ACCEPTED: {
    icon: CircleCheck,
    className: "text-emerald-600 dark:text-emerald-400",
    label: "Accepted",
  },
  TEST_REJECTED: {
    icon: CircleX,
    className: "text-destructive",
    label: "Rejected",
  },
  PROCTORING_REVIEW_COMPLETED: {
    icon: Flag,
    className: "text-amber-600 dark:text-amber-400",
    label: "Under review",
  },
  TEACHER_FEEDBACK: {
    icon: MessageSquare,
    className: "text-sky-600 dark:text-sky-400",
    label: "Feedback",
  },
};

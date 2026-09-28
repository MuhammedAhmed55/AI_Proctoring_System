/**
 * Shapes for the Teacher module. Mirrors migrations 015/016 — nothing here
 * duplicates an admin type; subjects, sections and profiles are reused from
 * lib/types/admin.ts and lib/types/auth.ts.
 */

export type TestStatus = "DRAFT" | "SCHEDULED" | "COMPLETED";

/** What the UI shows. LIVE is derived from the clock, never stored. */
export type EffectiveTestStatus = "DRAFT" | "SCHEDULED" | "LIVE" | "COMPLETED";

export type QuestionType = "MCQ_SINGLE" | "TRUE_FALSE";

export type AttemptStatus = "IN_PROGRESS" | "SUBMITTED" | "AUTO_SUBMITTED" | "ABANDONED";

export interface TestRow {
  id: string;
  teacher_id: string;
  subject_id: string;
  section_id: string;
  title: string;
  description: string | null;
  scheduled_at: string | null;
  duration_minutes: number | null;
  total_marks: number;
  status: TestStatus;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

/** A test with the joined labels the list and detail views need. */
export interface TestWithContext extends TestRow {
  subject: { id: string; code: string; title: string } | null;
  section: { id: string; name: string } | null;
  question_count: number;
  attempt_count: number;
}

export interface QuestionOption {
  id: string;
  question_id: string;
  position: number;
  content: string;
  is_correct: boolean;
}

export interface TestQuestion {
  id: string;
  test_id: string;
  position: number;
  prompt: string;
  question_type: QuestionType;
  marks: number;
  options: QuestionOption[];
}

export interface ProctoringSettings {
  test_id: string;
  camera_enabled: boolean;
  fullscreen_enforced: boolean;
  tab_monitoring: boolean;
  phone_detection: boolean;
  book_detection: boolean;
  multiple_face_detection: boolean;
  tab_violation_threshold: number;
  phone_detection_threshold: number;
  book_detection_threshold: number;
  multiple_face_threshold: number;
  updated_at: string;
}

/** One row of teacher_assignments, resolved to human labels. */
export interface TeachingAssignment {
  id: string;
  subject_id: string;
  section_id: string;
  subject_code: string;
  subject_title: string;
  section_name: string;
  semester_number: number | null;
  program_code: string | null;
  session_name: string | null;
  student_count: number;
  /** Ids behind student_count, so a dashboard can count DISTINCT students
   *  across assignments instead of double-counting anyone enrolled in two of
   *  this teacher's subjects. */
  student_ids: string[];
}

export interface EligibleStudent {
  student_id: string;
  full_name: string | null;
  email: string;
  has_attempt: boolean;
}

export interface AttemptRow {
  id: string;
  test_id: string;
  student_id: string;
  started_at: string;
  submitted_at: string | null;
  status: AttemptStatus;
  score: number | null;
  total_marks: number | null;
  tab_violations: number;
  phone_detections: number;
  book_detections: number;
  multiple_face_detections: number;
  flagged: boolean;
  /** Added by migration 022. Null until a proctoring report is generated. */
  risk_score: number | null;
  looking_away_events: number;
  face_absent_events: number;
}

/**
 * One row of proctoring_reports (migration 022). The narrative a teacher reads,
 * plus whether a language model wrote it — shown plainly rather than left
 * ambiguous.
 */
export interface ProctoringReportRow {
  attempt_id: string;
  risk_score: number;
  summary: string;
  body: string;
  ai_generated: boolean;
  model: string | null;
  generated_at: string;
}

/** One closed violation event. Browser-reported events have no confidence. */
export interface ProctoringEventRow {
  kind: string;
  occurred_at: string;
  confidence: number | null;
  duration_seconds: number | null;
  severity: string | null;
}

/**
 * One stored frame, captured at the moment a violation was confirmed.
 *
 * `url` is a short-lived signed URL, resolved server-side under the teacher's
 * own session. The bucket is private and there is no public path to an image
 * of a student sitting an exam.
 */
export interface EvidenceImage {
  id: string;
  storage_path: string;
  captured_at: string;
  width: number | null;
  height: number | null;
  confidence: number | null;
  /** Null when the signed URL could not be created — shown as such, not hidden. */
  url: string | null;
}

/** A proctoring event with whatever evidence was captured during it. */
export interface EvidenceEvent {
  event_id: string;
  kind: string;
  occurred_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  confidence: number | null;
  severity: string | null;
  metadata: Record<string, unknown> | null;
  evidence: EvidenceImage[];
}

/** The examiner's judgement on an attempt (migration 024). */
export type AttemptDecision = "ACCEPTED" | "REJECTED" | "FLAGGED";

export interface AttemptReview {
  attempt_id: string;
  decision: AttemptDecision;
  comments: string | null;
  decided_at: string;
  reviewed_by: string;
  /** Resolved by teacher_attempt_review(); the reviewer may be an admin. */
  reviewer_name: string | null;
}

/**
 * One exam's cohort, as returned by teacher_exam_analytics(). Averages are
 * null rather than zero when nothing has been marked — zero would read as
 * "everyone scored nothing".
 */
export interface ExamAnalytics {
  test: {
    id: string;
    title: string;
    total_marks: number;
    scheduled_at: string | null;
    duration_minutes: number | null;
  };
  eligible: number;
  completed: number;
  in_progress: number;
  not_started: number;
  flagged: number;
  reviewed: number;
  average_score: number | null;
  average_risk: number | null;
  highest_score: number | null;
  lowest_score: number | null;
  decisions: { accepted: number; rejected: number; flagged: number };
  violation_totals: {
    tab_violations: number;
    phone_detections: number;
    book_detections: number;
    multiple_face_detections: number;
    looking_away_events: number;
    face_absent_events: number;
  };
}

/** An attempt with the labels the results table shows. */
export interface ResultRow extends AttemptRow {
  student: { id: string; full_name: string | null; email: string } | null;
  test: {
    id: string;
    title: string;
    total_marks: number;
    subject: { code: string; title: string } | null;
    section: { name: string } | null;
  } | null;
}

export interface TeacherDashboardStats {
  subjects: number;
  sections: number;
  students: number;
  upcoming: number;
  live: number;
  completed: number;
  drafts: number;
}

/**
 * Mirrors public.test_effective_status() (migration 015). Kept in step with it
 * deliberately: the database is authoritative for filtering and policy, this is
 * for rendering rows already fetched.
 */
export function effectiveTestStatus(
  test: Pick<TestRow, "status" | "scheduled_at" | "duration_minutes">,
  now: Date = new Date(),
): EffectiveTestStatus {
  if (test.status === "DRAFT") return "DRAFT";
  if (test.status === "COMPLETED") return "COMPLETED";
  if (!test.scheduled_at || test.duration_minutes === null) return "SCHEDULED";

  const start = new Date(test.scheduled_at).getTime();
  const end = start + test.duration_minutes * 60_000;
  const at = now.getTime();

  if (at < start) return "SCHEDULED";
  if (at <= end) return "LIVE";
  return "COMPLETED";
}

/** Percentage helper used by results, reports and analytics alike. */
export function percentage(score: number | null, total: number | null): number | null {
  if (score === null || !total) return null;
  return Math.round((score / total) * 100);
}

/**
 * The review-priority band for a risk score.
 *
 * Kept here rather than in a component because four surfaces show it — the
 * results table, the analytics page, the attempt review and the PDF — and they
 * must not disagree about where "medium" starts. The thresholds mirror
 * app/reports/pdf_report.py::_band.
 */
export function riskBand(score: number | null): {
  label: "None" | "Low" | "Medium" | "High" | "Not scored";
  className: string;
} {
  if (score === null) {
    return { label: "Not scored", className: "bg-muted text-muted-foreground" };
  }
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

export const DECISION_LABELS: Record<AttemptDecision, string> = {
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  FLAGGED: "Flagged",
};

export const DECISION_STYLES: Record<AttemptDecision, string> = {
  ACCEPTED: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  REJECTED: "bg-destructive/12 text-destructive",
  FLAGGED: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
};

/**
 * The same three colours without the tint, for the one place a decision is set
 * as a headline rather than a pill. A pill at display size stops reading as a
 * status and starts reading as a button.
 */
export const DECISION_TEXT_STYLES: Record<AttemptDecision, string> = {
  ACCEPTED: "text-emerald-700 dark:text-emerald-400",
  REJECTED: "text-destructive",
  FLAGGED: "text-amber-700 dark:text-amber-400",
};

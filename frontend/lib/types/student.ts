import type { AttemptStatus, EffectiveTestStatus } from "@/lib/types/teacher";

/**
 * Shapes for the Student module. Everything mirrors the RPCs in migration 019 —
 * there is no Student-specific Test/Question/Attempt model, only student-facing
 * projections of the existing ones.
 */

/** One row of student_list_tests(). */
export interface StudentTest {
  id: string;
  title: string;
  description: string | null;
  scheduled_at: string | null;
  duration_minutes: number | null;
  total_marks: number;
  effective_status: EffectiveTestStatus;
  subject_code: string;
  subject_title: string;
  section_name: string;
  teacher_name: string;
  question_count: number;
  attempt_id: string | null;
  attempt_status: AttemptStatus | null;
  attempt_score: number | null;
}

/**
 * One row of student_list_subjects(): one enrolled subject, paired with the
 * section whose curriculum holds it.
 *
 * `teacher_name` is "Not assigned" when no teacher has been assigned to that
 * subject for that section yet. The subject still appears — it is a real
 * enrolment, and migration 030 stopped hiding those.
 */
export interface StudentSubject {
  subject_id: string;
  subject_code: string;
  subject_title: string;
  credit_hours: number | null;
  department_name: string;
  section_id: string;
  section_name: string;
  program_code: string;
  semester_number: number;
  teacher_name: string;
  total_tests: number;
  upcoming_tests: number;
  live_tests: number;
  completed_tests: number;
  /** Null until something has been marked, so the UI shows a dash not 0%. */
  average_percentage: number | null;
}

/** Derived from the subject's own tests — never stored. */
export function subjectStatus(subject: StudentSubject): {
  label: string;
  tone: "live" | "upcoming" | "idle";
} {
  if (subject.live_tests > 0) return { label: "Test live now", tone: "live" };
  if (subject.upcoming_tests > 0) {
    return {
      label: `${subject.upcoming_tests} upcoming`,
      tone: "upcoming",
    };
  }
  return { label: "No tests scheduled", tone: "idle" };
}

/**
 * Which proctoring steps this specific test requires. Thresholds are absent by
 * design — the runtime needs to know a detector is on, not how much leeway it
 * has (migration 018).
 */
export interface ExamConfig {
  camera_enabled: boolean;
  fullscreen_enforced: boolean;
  tab_monitoring: boolean;
  phone_detection: boolean;
  book_detection: boolean;
  multiple_face_detection: boolean;
}

export const DEFAULT_EXAM_CONFIG: ExamConfig = {
  camera_enabled: false,
  fullscreen_enforced: false,
  tab_monitoring: false,
  phone_detection: false,
  book_detection: false,
  multiple_face_detection: false,
};

export interface PaperOption {
  id: string;
  content: string;
}

/** Note the absence of any correctness field — the key never reaches the client. */
export interface PaperQuestion {
  id: string;
  position: number;
  prompt: string;
  question_type: "MCQ_SINGLE" | "TRUE_FALSE";
  marks: number;
  options: PaperOption[];
}

/** The authoritative clock and saved answers, from student_attempt_state(). */
export interface AttemptState {
  attempt_id: string;
  test_id: string;
  status: AttemptStatus;
  started_at: string;
  submitted_at: string | null;
  ends_at: string | null;
  server_now: string;
  /** Null when the test has no time limit. */
  seconds_remaining: number | null;
  score: number | null;
  total_marks: number | null;
  /** question_id -> selected option_id */
  answers: Record<string, string>;
}

export interface StudentNotification {
  id: string;
  /** Mirrors public.notification_kind (migrations 018 and 025). */
  kind:
    | "TEST_PUBLISHED"
    | "TEST_STARTING_SOON"
    | "TEST_SUBMITTED"
    | "RESULT_PUBLISHED"
    | "TEST_ACCEPTED"
    | "TEST_REJECTED"
    | "TEACHER_FEEDBACK"
    | "PROCTORING_REVIEW_COMPLETED"
    | "SYSTEM";
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface ReviewQuestion {
  id: string;
  position: number;
  prompt: string;
  marks: number;
  selected_option_id: string | null;
  selected_content: string | null;
  is_correct: boolean | null;
  marks_awarded: number;
}

export interface AttemptReview {
  attempt_id: string;
  score: number | null;
  total_marks: number | null;
  submitted_at: string | null;
  questions: ReviewQuestion[];
}

export type ProctoringEventKind =
  | "TAB_SWITCH"
  | "FULLSCREEN_EXIT"
  | "CAMERA_DISABLED"
  | "PHONE_DETECTED"
  | "BOOK_DETECTED"
  | "MULTIPLE_FACE_DETECTED";

/** Whether this test still needs the pre-flight checks run. */
export function requiresPreflight(config: ExamConfig): boolean {
  return config.camera_enabled || config.fullscreen_enforced;
}

/** mm:ss, or h:mm:ss past an hour. */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

/** What the student can do with a test right now. */
export function testAction(test: StudentTest): {
  label: string;
  enabled: boolean;
  reason?: string;
} {
  if (test.attempt_status === "SUBMITTED" || test.attempt_status === "AUTO_SUBMITTED") {
    return { label: "View result", enabled: true };
  }
  if (test.effective_status === "LIVE") {
    return { label: test.attempt_id ? "Continue test" : "Start test", enabled: true };
  }
  if (test.effective_status === "SCHEDULED") {
    return { label: "Not started yet", enabled: false, reason: "This test has not opened yet." };
  }
  if (test.effective_status === "COMPLETED") {
    return test.attempt_id
      ? { label: "View result", enabled: true }
      : { label: "Missed", enabled: false, reason: "This test closed before you attempted it." };
  }
  return { label: "Unavailable", enabled: false };
}

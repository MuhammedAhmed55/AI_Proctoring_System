import type { SupabaseClient } from "@supabase/supabase-js";

import { AuthServiceError } from "@/lib/services/auth.service";
import {
  DEFAULT_EXAM_CONFIG,
  type AttemptReview,
  type AttemptState,
  type ExamConfig,
  type PaperQuestion,
  type ProctoringEventKind,
  type StudentNotification,
  type StudentSubject,
  type StudentTest,
} from "@/lib/types/student";

/**
 * The Student module has no repository of its own on purpose: every operation
 * is a single RPC (migration 019), so a repository layer would be a file of
 * one-line pass-throughs. Reads that are plain table selects — notifications —
 * go through Supabase directly here, governed by RLS.
 *
 * Nothing in this file decides authorization. Each function re-derives the
 * caller from auth.uid() inside the database; the ids below are arguments the
 * database validates, not permissions this layer grants.
 */

function toFriendlyError(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes("student privileges required")) {
    return "You do not have permission to do that.";
  }
  if (lower.includes("attempt not found")) {
    return "That attempt could not be found.";
  }
  if (lower.includes("not eligible")) {
    return "You are not enrolled in the subject and section for this test.";
  }
  if (lower.includes("already submitted")) {
    return "You have already submitted this test.";
  }
  if (lower.includes("has not started yet")) {
    return "This test has not opened yet.";
  }
  if (lower.includes("already closed")) {
    return "This test has closed.";
  }
  if (lower.includes("not been scheduled")) {
    return "This test has not been scheduled yet.";
  }
  if (lower.includes("time is up")) {
    return "Time is up — your test has been submitted automatically.";
  }
  if (lower.includes("not part of this test") || lower.includes("not part of this question")) {
    return "That answer does not belong to this test.";
  }
  if (lower.includes("has not been submitted yet")) {
    return "This attempt is still in progress.";
  }
  if (lower.includes("duplicate key") && lower.includes("test_attempts")) {
    // The unique constraint from migration 015 is the real one-attempt rule.
    return "You already have an attempt for this test.";
  }
  if (lower.includes("read-only transaction")) {
    // A STABLE function taking a row lock. Should not happen after migration
    // 023, but a bare "something went wrong" here cost real debugging time.
    return (
      "The database rejected a read. If this is a fresh setup, run " +
      "supabase/migrations/023."
    );
  }
  if (lower.includes("row-level security")) {
    return (
      "The database rejected this request. If this is a fresh setup, re-run " +
      "supabase/migrations/018 and 019."
    );
  }

  return "Something went wrong. Please try again.";
}

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) {
    console.error("[studentService]", result.error.message);
    throw new AuthServiceError(toFriendlyError(result.error.message), 400);
  }
  if (result.data === null) {
    throw new AuthServiceError("Something went wrong. Please try again.", 500);
  }
  return result.data;
}

export const studentService = {
  /** Every test this student is eligible for, published only. */
  async listTests(supabase: SupabaseClient): Promise<StudentTest[]> {
    const { data, error } = await supabase.rpc("student_list_tests");
    if (error) {
      console.error("[studentService.listTests]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return (data ?? []) as StudentTest[];
  },

  async getTest(supabase: SupabaseClient, testId: string): Promise<StudentTest | null> {
    const tests = await this.listTests(supabase);
    // Filtered from the eligible set rather than fetched by id, so a test the
    // student cannot sit is simply absent instead of needing its own check.
    return tests.find((test) => test.id === testId) ?? null;
  },

  /** The subjects this student is enrolled in, with their section and teacher. */
  async listSubjects(supabase: SupabaseClient): Promise<StudentSubject[]> {
    const { data, error } = await supabase.rpc("student_list_subjects");
    if (error) {
      console.error("[studentService.listSubjects]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return (data ?? []) as StudentSubject[];
  },

  async getExamConfig(supabase: SupabaseClient, testId: string): Promise<ExamConfig> {
    const { data, error } = await supabase.rpc("student_exam_config", { p_test_id: testId });
    if (error) {
      console.error("[studentService.getExamConfig]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return { ...DEFAULT_EXAM_CONFIG, ...((data ?? {}) as Partial<ExamConfig>) };
  },

  /** Creates the attempt, or returns the existing one so a refresh resumes. */
  async startAttempt(supabase: SupabaseClient, testId: string) {
    return unwrap(
      await supabase.rpc("student_start_attempt", { p_test_id: testId }).single(),
    );
  },

  async getAttemptState(supabase: SupabaseClient, attemptId: string): Promise<AttemptState> {
    const { data, error } = await supabase.rpc("student_attempt_state", {
      p_attempt_id: attemptId,
    });
    if (error) {
      console.error("[studentService.getAttemptState]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return data as AttemptState;
  },

  async getPaper(supabase: SupabaseClient, attemptId: string): Promise<PaperQuestion[]> {
    const { data, error } = await supabase.rpc("student_get_paper", {
      p_attempt_id: attemptId,
    });
    if (error) {
      console.error("[studentService.getPaper]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return (data ?? []) as PaperQuestion[];
  },

  async saveAnswer(
    supabase: SupabaseClient,
    attemptId: string,
    questionId: string,
    optionId: string | null,
  ) {
    const { error } = await supabase.rpc("student_save_answer", {
      p_attempt_id: attemptId,
      p_question_id: questionId,
      p_option_id: optionId,
    });
    if (error) {
      console.error("[studentService.saveAnswer]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
  },

  async submitAttempt(supabase: SupabaseClient, attemptId: string) {
    const { data, error } = await supabase.rpc("student_submit_attempt", {
      p_attempt_id: attemptId,
    });
    if (error) {
      console.error("[studentService.submitAttempt]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return data as {
      attempt_id: string;
      status: string;
      score: number | null;
      total_marks: number | null;
      already_submitted: boolean;
    };
  },

  async recordProctoringEvent(
    supabase: SupabaseClient,
    attemptId: string,
    kind: ProctoringEventKind,
    metadata: Record<string, unknown> = {},
  ) {
    const { error } = await supabase.rpc("student_record_proctoring_event", {
      p_attempt_id: attemptId,
      p_kind: kind,
      p_metadata: metadata,
    });
    if (error) {
      // A dropped invigilation event must never interrupt the exam, so this is
      // logged and swallowed rather than surfaced to the student.
      console.error("[studentService.recordProctoringEvent]", error.message);
    }
  },

  async getAttemptReview(supabase: SupabaseClient, attemptId: string): Promise<AttemptReview> {
    const { data, error } = await supabase.rpc("student_attempt_review", {
      p_attempt_id: attemptId,
    });
    if (error) {
      console.error("[studentService.getAttemptReview]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return data as AttemptReview;
  },

  // --- notifications (plain table reads, scoped by RLS) ----------------

  async listNotifications(supabase: SupabaseClient): Promise<StudentNotification[]> {
    const { data, error } = await supabase
      .from("notifications")
      .select("id, kind, title, body, link, read_at, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) {
      console.error("[studentService.listNotifications]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return (data ?? []) as StudentNotification[];
  },

  /**
   * The newest few notifications, for the top bar's panel.
   *
   * Deliberately not listNotifications(): that reads up to 100 rows for the
   * notifications page, and the panel shows a window. Ordering and RLS scoping
   * are identical, so the two surfaces agree on what is newest.
   */
  async listRecentNotifications(
    supabase: SupabaseClient,
    limit = 8,
  ): Promise<StudentNotification[]> {
    const { data, error } = await supabase
      .from("notifications")
      .select("id, kind, title, body, link, read_at, created_at")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) {
      // A failure here is not worth failing a page render over: the worst
      // case is an empty panel, not a broken console.
      console.error("[studentService.listRecentNotifications]", error.message);
      return [];
    }
    return (data ?? []) as StudentNotification[];
  },

  /**
   * How many notifications are waiting, for the topbar's bell.
   *
   * head + exact count so nothing is transferred but the number itself; RLS
   * scopes it to the signed-in recipient exactly as the list read does. A
   * failure here is not worth failing a page render over, so it degrades to
   * zero - the worst case is a missing dot, not a broken console.
   */
  async countUnreadNotifications(supabase: SupabaseClient): Promise<number> {
    const { count, error } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null);
    if (error) {
      console.error("[studentService.countUnreadNotifications]", error.message);
      return 0;
    }
    return count ?? 0;
  },

  /**
   * Marks everything still unread for the signed-in student.
   *
   * No id list, so it cannot be limited by whatever window the caller happens
   * to be showing. RLS scopes the UPDATE to this recipient and the column
   * grant below still applies, so the widened WHERE clause does not widen what
   * a student may touch.
   */
  async markAllNotificationsRead(supabase: SupabaseClient): Promise<number> {
    const { data, error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null)
      .select("id");
    if (error) {
      console.error("[studentService.markAllNotificationsRead]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return data?.length ?? 0;
  },

  /**
   * `authenticated` holds a column grant on read_at alone (migration 018), so
   * an UPDATE touching any other column is refused by Postgres before RLS is
   * even consulted.
   */
  async markNotificationsRead(supabase: SupabaseClient, ids: string[]) {
    if (ids.length === 0) return;
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .in("id", ids)
      .is("read_at", null);
    if (error) {
      console.error("[studentService.markNotificationsRead]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
  },

  /** Everything the dashboard needs, from one pass over the eligible tests. */
  async getOverview(supabase: SupabaseClient) {
    const [tests, notifications] = await Promise.all([
      this.listTests(supabase),
      this.listNotifications(supabase),
    ]);

    const submitted = tests.filter(
      (t) => t.attempt_status === "SUBMITTED" || t.attempt_status === "AUTO_SUBMITTED",
    );

    return {
      tests,
      notifications,
      unread: notifications.filter((n) => n.read_at === null).length,
      stats: {
        upcoming: tests.filter((t) => t.effective_status === "SCHEDULED").length,
        live: tests.filter(
          (t) =>
            t.effective_status === "LIVE" &&
            t.attempt_status !== "SUBMITTED" &&
            t.attempt_status !== "AUTO_SUBMITTED",
        ).length,
        completed: submitted.length,
        results: submitted.filter((t) => t.attempt_score !== null).length,
      },
    };
  },
};

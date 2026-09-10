import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Data access for the Teacher module.
 *
 * Every read runs as the signed-in teacher, so RLS (migration 016) is what
 * actually authorizes it — this layer adds no privilege of its own. The
 * `teacher_id` / owner filters below are for index selectivity and clear
 * intent, not for security: removing one would change performance, not who can
 * see what.
 */

const TEST_SELECT = `
  *,
  subject:subjects (id, code, title),
  section:sections (id, name)
`;

export const teacherRepository = {
  /** The admin-configured (subject, section) pairs this teacher may act on. */
  async listAssignments(supabase: SupabaseClient, teacherId: string) {
    return supabase
      .from("teacher_assignments")
      .select(
        `
        id, subject_id, section_id,
        subject:subjects (id, code, title),
        section:sections (
          id, name,
          semester:semesters (
            number,
            program:programs (code),
            academic_session:academic_sessions (name)
          )
        )
      `,
      )
      .eq("teacher_id", teacherId)
      .order("created_at", { ascending: true });
  },

  /** Student ids enrolled in a subject. Combined with the section roster by
   *  the service to produce the same intersection the database uses for test
   *  eligibility, so the count a teacher sees never disagrees with who can
   *  actually sit a test. */
  async listSubjectEnrollees(supabase: SupabaseClient, subjectId: string) {
    return supabase.from("subject_enrollments").select("student_id").eq("subject_id", subjectId);
  },

  /** Everyone in a section, for the section roster view. */
  async listSectionStudents(supabase: SupabaseClient, sectionId: string) {
    return supabase
      .from("section_enrollments")
      .select(
        `
        student_id, created_at,
        student:profiles!section_enrollments_student_id_fkey (id, full_name, email, status)
      `,
      )
      .eq("section_id", sectionId);
  },

  // --- tests ---------------------------------------------------------

  async listTests(supabase: SupabaseClient, teacherId: string) {
    return supabase
      .from("tests")
      .select(TEST_SELECT)
      .eq("teacher_id", teacherId)
      .order("scheduled_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false });
  },

  async getTest(supabase: SupabaseClient, testId: string) {
    return supabase.from("tests").select(TEST_SELECT).eq("id", testId).maybeSingle();
  },

  /**
   * Creation goes through the RPC rather than a direct insert, in line with
   * every other privileged write in this codebase. teacher_id is not passed:
   * the function takes it from auth.uid(), so a client cannot author a test in
   * someone else's name.
   */
  async createTest(
    supabase: SupabaseClient,
    args: {
      subjectId: string;
      sectionId: string;
      title: string;
      description: string | null;
      scheduledAt: string | null;
      durationMinutes: number | null;
    },
  ) {
    return supabase
      .rpc("teacher_create_test", {
        p_subject_id: args.subjectId,
        p_section_id: args.sectionId,
        p_title: args.title,
        p_description: args.description,
        p_scheduled_at: args.scheduledAt,
        p_duration_minutes: args.durationMinutes,
      })
      .single();
  },

  async updateTest(supabase: SupabaseClient, testId: string, values: Record<string, unknown>) {
    return supabase.from("tests").update(values).eq("id", testId).select(TEST_SELECT).single();
  },

  async deleteTest(supabase: SupabaseClient, testId: string) {
    return supabase.from("tests").delete().eq("id", testId);
  },

  async publishTest(supabase: SupabaseClient, testId: string) {
    return supabase.rpc("teacher_publish_test", { p_test_id: testId }).single();
  },

  async unpublishTest(supabase: SupabaseClient, testId: string) {
    return supabase.rpc("teacher_unpublish_test", { p_test_id: testId }).single();
  },

  /** Counts per test, in one round trip rather than N. */
  async countQuestionsByTest(supabase: SupabaseClient, testIds: string[]) {
    return supabase.from("test_questions").select("test_id").in("test_id", testIds);
  },

  async countAttemptsByTest(supabase: SupabaseClient, testIds: string[]) {
    return supabase.from("test_attempts").select("test_id").in("test_id", testIds);
  },

  // --- questions -----------------------------------------------------

  async listQuestions(supabase: SupabaseClient, testId: string) {
    return supabase
      .from("test_questions")
      .select(
        `
        *,
        options:test_question_options (id, question_id, position, content, is_correct)
      `,
      )
      .eq("test_id", testId)
      .order("position", { ascending: true });
  },

  async nextQuestionPosition(supabase: SupabaseClient, testId: string) {
    return supabase
      .from("test_questions")
      .select("position")
      .eq("test_id", testId)
      .order("position", { ascending: false })
      .limit(1);
  },

  async insertQuestion(supabase: SupabaseClient, values: Record<string, unknown>) {
    return supabase.from("test_questions").insert(values).select("*").single();
  },

  async updateQuestion(
    supabase: SupabaseClient,
    questionId: string,
    values: Record<string, unknown>,
  ) {
    return supabase.from("test_questions").update(values).eq("id", questionId).select("*").single();
  },

  async deleteQuestion(supabase: SupabaseClient, questionId: string) {
    return supabase.from("test_questions").delete().eq("id", questionId);
  },

  async replaceOptions(
    supabase: SupabaseClient,
    questionId: string,
    options: { position: number; content: string; is_correct: boolean }[],
  ) {
    // Delete-then-insert rather than diffing: options have no identity of their
    // own from the teacher's point of view, and a partial-unique index enforces
    // one correct answer either way.
    const { error } = await supabase
      .from("test_question_options")
      .delete()
      .eq("question_id", questionId);
    if (error) return { data: null, error };

    return supabase
      .from("test_question_options")
      .insert(options.map((o) => ({ ...o, question_id: questionId })))
      .select("*");
  },

  async reorderQuestions(supabase: SupabaseClient, testId: string, questionIds: string[]) {
    return supabase.rpc("teacher_reorder_questions", {
      p_test_id: testId,
      p_question_ids: questionIds,
    });
  },

  // --- proctoring ----------------------------------------------------

  async getProctoringSettings(supabase: SupabaseClient, testId: string) {
    return supabase
      .from("test_proctoring_settings")
      .select("*")
      .eq("test_id", testId)
      .maybeSingle();
  },

  async updateProctoringSettings(
    supabase: SupabaseClient,
    testId: string,
    values: Record<string, unknown>,
  ) {
    return supabase
      .from("test_proctoring_settings")
      .update(values)
      .eq("test_id", testId)
      .select("*")
      .single();
  },

  // --- eligibility & results -----------------------------------------

  /** Guarded inside the database; a non-owner gets a 42501 back. */
  async listEligibleStudents(supabase: SupabaseClient, testId: string) {
    return supabase.rpc("test_eligible_students", { p_test_id: testId });
  },

  async listResults(supabase: SupabaseClient, teacherId: string) {
    return supabase
      .from("test_attempts")
      .select(
        `
        *,
        student:profiles!test_attempts_student_id_fkey (id, full_name, email),
        test:tests!inner (
          id, title, total_marks, teacher_id,
          subject:subjects (code, title),
          section:sections (name)
        )
      `,
      )
      .eq("test.teacher_id", teacherId)
      .order("submitted_at", { ascending: false, nullsFirst: false });
  },

  /**
   * The per-exam cohort figures. An RPC because "not started" needs the
   * eligible roster, which is derived from two enrollment tables the teacher
   * cannot read directly.
   */
  async examAnalytics(supabase: SupabaseClient, testId: string) {
    return supabase.rpc("teacher_exam_analytics", { p_test_id: testId });
  },

  /**
   * Events with their evidence, in one read. An RPC so the images arrive
   * already grouped by event instead of the page issuing a query per event.
   */
  async attemptEvidence(supabase: SupabaseClient, attemptId: string) {
    return supabase.rpc("teacher_attempt_evidence", { p_attempt_id: attemptId });
  },

  /**
   * An RPC, not a table read: it resolves the reviewer's name, which no policy
   * lets a teacher look up from profiles.
   */
  async getAttemptReview(supabase: SupabaseClient, attemptId: string) {
    return supabase.rpc("teacher_attempt_review", { p_attempt_id: attemptId });
  },

  /** Reviews for a whole test, so the results table can show decision status. */
  async listAttemptReviews(supabase: SupabaseClient, attemptIds: string[]) {
    return supabase
      .from("attempt_reviews")
      .select("attempt_id, decision, decided_at")
      .in("attempt_id", attemptIds);
  },

  /**
   * Writes go through the RPC, not the table: it re-derives ownership from
   * auth.uid() and writes the audit entry in the same transaction.
   */
  async recordDecision(
    supabase: SupabaseClient,
    attemptId: string,
    decision: string,
    comments: string | null,
  ) {
    return supabase.rpc("teacher_record_decision", {
      p_attempt_id: attemptId,
      p_decision: decision,
      p_comments: comments,
    });
  },
};

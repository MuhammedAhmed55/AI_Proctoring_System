import type { SupabaseClient } from "@supabase/supabase-js";

import { teacherRepository } from "@/lib/repositories/teacher.repository";
import { AuthServiceError } from "@/lib/services/auth.service";
import {
  effectiveTestStatus,
  percentage,
  type EligibleStudent,
  type ProctoringSettings,
  type ResultRow,
  type TeachingAssignment,
  type TestQuestion,
  type TestWithContext,
} from "@/lib/types/teacher";
import type {
  CreateTestInput,
  ProctoringSettingsInput,
  QuestionInput,
  UpdateTestInput,
} from "@/lib/validators/teacher.validators";

/**
 * Maps Postgres errors to messages safe to show a teacher. Raw messages leak
 * schema detail, so only recognised shapes are surfaced — same policy as
 * adminService.
 */
function toFriendlyError(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes("teacher privileges required")) {
    return "You do not have permission to do that.";
  }
  if (lower.includes("only your own") || lower.includes("only publish your own")) {
    return "That test belongs to another teacher.";
  }
  // The composite FK from migration 015. This is the message a teacher sees if
  // they somehow submit a subject/section they were never assigned.
  if (lower.includes("tests_requires_assignment")) {
    return "You are not assigned to that subject and section.";
  }
  if (lower.includes("tests_schedulable")) {
    return "Set a date, duration and at least one question before scheduling.";
  }
  if (lower.includes("test_question_options_single_correct")) {
    return "A question can only have one correct answer.";
  }
  if (lower.includes("only a draft can be published")) {
    return "This test has already been published.";
  }
  if (lower.includes("start time must be in the future")) {
    return "Choose a start time in the future.";
  }
  if (lower.includes("already started")) {
    return "This test has already started and can no longer be changed.";
  }
  if (lower.includes("correct answer")) {
    return message; // Already phrased for a human by teacher_publish_test().
  }
  if (lower.includes("add at least one question")) {
    return "Add at least one question before publishing.";
  }
  if (lower.includes("not authorized")) {
    return "You do not have access to that test.";
  }
  if (lower.includes("row-level security")) {
    // Almost always a partially applied migration: RLS enabled with no policy
    // attached. Say so, rather than leaving a dead end.
    return (
      "The database rejected this write. If this is a fresh setup, re-run " +
      "supabase/migrations/017 — it re-creates the access policies."
    );
  }
  if (lower.includes("violates foreign key") && lower.includes("still referenced")) {
    return "This record is still in use and cannot be deleted.";
  }
  if (lower.includes("duplicate key")) {
    return "That record already exists.";
  }

  return "Something went wrong. Please try again.";
}

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) {
    console.error("[teacherService]", result.error.message);
    throw new AuthServiceError(toFriendlyError(result.error.message), 400);
  }
  if (result.data === null) {
    throw new AuthServiceError("Something went wrong. Please try again.", 500);
  }
  return result.data;
}

/** Empty strings from form inputs become NULL, not ''. */
const blank = (value?: string | null) =>
  value !== undefined && value !== null && value.trim() !== "" ? value.trim() : null;

/**
 * Re-checks that this teacher owns the test before any write.
 *
 * RLS already refuses the write, but failing here produces a clear 403 with a
 * useful message instead of a confusing empty result, and it stops us issuing
 * a pointless round trip. It is defence in depth, never the only check.
 */
async function assertOwnedTest(supabase: SupabaseClient, testId: string, teacherId: string) {
  const { data, error } = await teacherRepository.getTest(supabase, testId);
  if (error) {
    console.error("[teacherService.assertOwnedTest]", error.message);
    throw new AuthServiceError("Something went wrong. Please try again.", 500);
  }
  // RLS makes another teacher's test invisible, so "not found" and "not yours"
  // are the same answer — and we deliberately do not distinguish them.
  if (!data || (data as { teacher_id: string }).teacher_id !== teacherId) {
    throw new AuthServiceError("That test could not be found.", 404);
  }
  return data as unknown as TestWithContext;
}

export const teacherService = {
  /**
   * The teacher's assignments with a student count each. The count is the
   * intersection of the section roster and the subject roster — the same rule
   * the database uses for eligibility, so the number here is the number who can
   * actually sit a test on that pairing.
   */
  async listAssignments(
    supabase: SupabaseClient,
    teacherId: string,
  ): Promise<TeachingAssignment[]> {
    const { data, error } = await teacherRepository.listAssignments(supabase, teacherId);
    if (error) {
      console.error("[teacherService.listAssignments]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }

    const rows = (data ?? []) as unknown as {
      id: string;
      subject_id: string;
      section_id: string;
      subject: { id: string; code: string; title: string } | null;
      section: {
        id: string;
        name: string;
        semester: {
          number: number;
          program: { code: string } | null;
          academic_session: { name: string } | null;
        } | null;
      } | null;
    }[];

    const rosters = await Promise.all(
      rows.map(async (row) => {
        const [sectionRes, subjectRes] = await Promise.all([
          teacherRepository.listSectionStudents(supabase, row.section_id),
          teacherRepository.listSubjectEnrollees(supabase, row.subject_id),
        ]);
        const inSubject = new Set(
          (subjectRes.data ?? []).map((r) => (r as { student_id: string }).student_id),
        );
        const sectionRows = (sectionRes.data ?? []) as unknown as {
          student_id: string;
          student: { status: string } | null;
        }[];
        return sectionRows
          .filter((r) => inSubject.has(r.student_id) && r.student?.status === "APPROVED")
          .map((r) => r.student_id);
      }),
    );

    return rows.map((row, i) => ({
      id: row.id,
      subject_id: row.subject_id,
      section_id: row.section_id,
      subject_code: row.subject?.code ?? "—",
      subject_title: row.subject?.title ?? "Unknown subject",
      section_name: row.section?.name ?? "—",
      semester_number: row.section?.semester?.number ?? null,
      program_code: row.section?.semester?.program?.code ?? null,
      session_name: row.section?.semester?.academic_session?.name ?? null,
      student_count: rosters[i].length,
      student_ids: rosters[i],
    }));
  },

  /** Everyone in a section, for the roster view. Read-only by design. */
  async listSectionRoster(supabase: SupabaseClient, sectionId: string) {
    const { data, error } = await teacherRepository.listSectionStudents(supabase, sectionId);
    if (error) {
      console.error("[teacherService.listSectionRoster]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    const rows = (data ?? []) as unknown as {
      student_id: string;
      created_at: string;
      student: { id: string; full_name: string | null; email: string; status: string } | null;
    }[];
    return rows
      .filter((r) => r.student)
      .map((r) => ({
        id: r.student!.id,
        full_name: r.student!.full_name,
        email: r.student!.email,
        status: r.student!.status,
        enrolled_at: r.created_at,
      }))
      .sort((a, b) => (a.full_name ?? a.email).localeCompare(b.full_name ?? b.email));
  },

  // --- tests ---------------------------------------------------------

  async listTests(supabase: SupabaseClient, teacherId: string): Promise<TestWithContext[]> {
    const { data, error } = await teacherRepository.listTests(supabase, teacherId);
    if (error) {
      console.error("[teacherService.listTests]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }

    const tests = (data ?? []) as unknown as TestWithContext[];
    if (tests.length === 0) return [];

    // Two extra queries rather than one per test.
    const ids = tests.map((t) => t.id);
    const [questions, attempts] = await Promise.all([
      teacherRepository.countQuestionsByTest(supabase, ids),
      teacherRepository.countAttemptsByTest(supabase, ids),
    ]);

    const tally = (rows: { test_id: string }[] | null) => {
      const map = new Map<string, number>();
      for (const row of rows ?? []) map.set(row.test_id, (map.get(row.test_id) ?? 0) + 1);
      return map;
    };
    const questionCounts = tally(questions.data as { test_id: string }[] | null);
    const attemptCounts = tally(attempts.data as { test_id: string }[] | null);

    return tests.map((test) => ({
      ...test,
      question_count: questionCounts.get(test.id) ?? 0,
      attempt_count: attemptCounts.get(test.id) ?? 0,
    }));
  },

  async getTest(supabase: SupabaseClient, testId: string, teacherId: string) {
    return assertOwnedTest(supabase, testId, teacherId);
  },

  /**
   * Create. The subject/section are NOT trusted from the client: the composite
   * foreign key on public.tests refuses any pair this teacher was not assigned,
   * so a forged id fails at the database rather than being filtered in the UI.
   */
  async createTest(supabase: SupabaseClient, input: CreateTestInput) {
    return unwrap(
      await teacherRepository.createTest(supabase, {
        subjectId: input.subjectId,
        sectionId: input.sectionId,
        title: input.title,
        description: blank(input.description),
        scheduledAt: blank(input.scheduledAt),
        durationMinutes: input.durationMinutes ?? null,
      }),
    );
  },

  async updateTest(
    supabase: SupabaseClient,
    testId: string,
    teacherId: string,
    input: UpdateTestInput,
  ) {
    const test = await assertOwnedTest(supabase, testId, teacherId);

    // Once students can see it, the shape of the test is fixed. Editing a live
    // or finished test would change what people already answered.
    const status = effectiveTestStatus(test);
    if (status === "LIVE" || status === "COMPLETED") {
      throw new AuthServiceError("A live or completed test can no longer be edited.", 409);
    }

    const values: Record<string, unknown> = {};
    if (input.title !== undefined) values.title = input.title;
    if (input.description !== undefined) values.description = blank(input.description);
    if (input.scheduledAt !== undefined) values.scheduled_at = blank(input.scheduledAt);
    if (input.durationMinutes !== undefined) values.duration_minutes = input.durationMinutes;
    if (input.subjectId !== undefined) values.subject_id = input.subjectId;
    if (input.sectionId !== undefined) values.section_id = input.sectionId;

    if (Object.keys(values).length === 0) return test;
    return unwrap(await teacherRepository.updateTest(supabase, testId, values));
  },

  async deleteTest(supabase: SupabaseClient, testId: string, teacherId: string) {
    await assertOwnedTest(supabase, testId, teacherId);
    const { error } = await teacherRepository.deleteTest(supabase, testId);
    if (error) {
      console.error("[teacherService.deleteTest]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
  },

  /** Validation and the status change happen inside teacher_publish_test(). */
  async publishTest(supabase: SupabaseClient, testId: string, teacherId: string) {
    await assertOwnedTest(supabase, testId, teacherId);
    return unwrap(await teacherRepository.publishTest(supabase, testId));
  },

  async unpublishTest(supabase: SupabaseClient, testId: string, teacherId: string) {
    await assertOwnedTest(supabase, testId, teacherId);
    return unwrap(await teacherRepository.unpublishTest(supabase, testId));
  },

  // --- questions -----------------------------------------------------

  async listQuestions(supabase: SupabaseClient, testId: string): Promise<TestQuestion[]> {
    const { data, error } = await teacherRepository.listQuestions(supabase, testId);
    if (error) {
      console.error("[teacherService.listQuestions]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    const rows = (data ?? []) as unknown as TestQuestion[];
    return rows.map((q) => ({
      ...q,
      options: [...(q.options ?? [])].sort((a, b) => a.position - b.position),
    }));
  },

  async addQuestion(
    supabase: SupabaseClient,
    testId: string,
    teacherId: string,
    input: QuestionInput,
  ) {
    await assertOwnedTest(supabase, testId, teacherId);

    const { data: last } = await teacherRepository.nextQuestionPosition(supabase, testId);
    const position = ((last?.[0] as { position: number } | undefined)?.position ?? 0) + 1;

    const question = unwrap(
      await teacherRepository.insertQuestion(supabase, {
        test_id: testId,
        position,
        prompt: input.prompt,
        question_type: input.questionType,
        marks: input.marks,
      }),
    ) as { id: string };

    const options = unwrap(
      await teacherRepository.replaceOptions(
        supabase,
        question.id,
        input.options.map((o, i) => ({
          position: i + 1,
          content: o.content,
          is_correct: o.isCorrect,
        })),
      ),
    );

    return { ...question, options };
  },

  async updateQuestion(
    supabase: SupabaseClient,
    testId: string,
    questionId: string,
    teacherId: string,
    input: QuestionInput,
  ) {
    await assertOwnedTest(supabase, testId, teacherId);

    const question = unwrap(
      await teacherRepository.updateQuestion(supabase, questionId, {
        prompt: input.prompt,
        question_type: input.questionType,
        marks: input.marks,
      }),
    ) as { id: string };

    const options = unwrap(
      await teacherRepository.replaceOptions(
        supabase,
        questionId,
        input.options.map((o, i) => ({
          position: i + 1,
          content: o.content,
          is_correct: o.isCorrect,
        })),
      ),
    );

    return { ...question, options };
  },

  async deleteQuestion(
    supabase: SupabaseClient,
    testId: string,
    questionId: string,
    teacherId: string,
  ) {
    await assertOwnedTest(supabase, testId, teacherId);
    const { error } = await teacherRepository.deleteQuestion(supabase, questionId);
    if (error) {
      console.error("[teacherService.deleteQuestion]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
  },

  async reorderQuestions(
    supabase: SupabaseClient,
    testId: string,
    teacherId: string,
    questionIds: string[],
  ) {
    await assertOwnedTest(supabase, testId, teacherId);
    const { error } = await teacherRepository.reorderQuestions(supabase, testId, questionIds);
    if (error) {
      console.error("[teacherService.reorderQuestions]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
  },

  // --- proctoring ----------------------------------------------------

  async getProctoringSettings(
    supabase: SupabaseClient,
    testId: string,
  ): Promise<ProctoringSettings | null> {
    const { data, error } = await teacherRepository.getProctoringSettings(supabase, testId);
    if (error) {
      console.error("[teacherService.getProctoringSettings]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return (data as ProctoringSettings | null) ?? null;
  },

  async updateProctoringSettings(
    supabase: SupabaseClient,
    testId: string,
    teacherId: string,
    input: ProctoringSettingsInput,
  ) {
    const test = await assertOwnedTest(supabase, testId, teacherId);

    // A live test must keep the configuration it started with, or invigilation
    // rules would change under the students sitting it.
    if (effectiveTestStatus(test) === "LIVE") {
      throw new AuthServiceError(
        "Proctoring cannot be changed while the test is live.",
        409,
      );
    }

    const values: Record<string, unknown> = {};
    const map: Record<keyof ProctoringSettingsInput, string> = {
      cameraEnabled: "camera_enabled",
      fullscreenEnforced: "fullscreen_enforced",
      tabMonitoring: "tab_monitoring",
      phoneDetection: "phone_detection",
      bookDetection: "book_detection",
      multipleFaceDetection: "multiple_face_detection",
      tabViolationThreshold: "tab_violation_threshold",
      phoneDetectionThreshold: "phone_detection_threshold",
      bookDetectionThreshold: "book_detection_threshold",
      multipleFaceThreshold: "multiple_face_threshold",
    };
    for (const [key, column] of Object.entries(map)) {
      const value = input[key as keyof ProctoringSettingsInput];
      if (value !== undefined) values[column] = value;
    }

    if (Object.keys(values).length === 0) {
      return this.getProctoringSettings(supabase, testId);
    }
    return unwrap(await teacherRepository.updateProctoringSettings(supabase, testId, values));
  },

  // --- eligibility & results -----------------------------------------

  async listEligibleStudents(
    supabase: SupabaseClient,
    testId: string,
  ): Promise<EligibleStudent[]> {
    const { data, error } = await teacherRepository.listEligibleStudents(supabase, testId);
    if (error) {
      console.error("[teacherService.listEligibleStudents]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return (data ?? []) as EligibleStudent[];
  },

  async listResults(supabase: SupabaseClient, teacherId: string): Promise<ResultRow[]> {
    const { data, error } = await teacherRepository.listResults(supabase, teacherId);
    if (error) {
      console.error("[teacherService.listResults]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return (data ?? []) as unknown as ResultRow[];
  },

  /**
   * Everything the dashboard, reports and analytics pages need, derived from
   * the same two reads so the numbers cannot disagree between pages.
   */
  async getOverview(supabase: SupabaseClient, teacherId: string) {
    const [assignments, tests, results] = await Promise.all([
      this.listAssignments(supabase, teacherId),
      this.listTests(supabase, teacherId),
      this.listResults(supabase, teacherId),
    ]);

    const byStatus = { DRAFT: 0, SCHEDULED: 0, LIVE: 0, COMPLETED: 0 };
    for (const test of tests) byStatus[effectiveTestStatus(test)] += 1;

    const subjects = new Set(assignments.map((a) => a.subject_id));
    const sections = new Set(assignments.map((a) => a.section_id));

    const graded = results.filter((r) => r.score !== null && r.total_marks);
    const percentages = graded
      .map((r) => percentage(r.score, r.total_marks))
      .filter((p): p is number => p !== null);

    const average =
      percentages.length > 0
        ? Math.round(percentages.reduce((a, b) => a + b, 0) / percentages.length)
        : null;
    const passRate =
      percentages.length > 0
        ? Math.round((percentages.filter((p) => p >= 50).length / percentages.length) * 100)
        : null;

    return {
      assignments,
      tests,
      results,
      stats: {
        subjects: subjects.size,
        sections: sections.size,
        // Distinct across every assignment: a student taking two of this
        // teacher's subjects is still one student.
        students: new Set(assignments.flatMap((a) => a.student_ids)).size,
        upcoming: byStatus.SCHEDULED,
        live: byStatus.LIVE,
        completed: byStatus.COMPLETED,
        drafts: byStatus.DRAFT,
      },
      performance: {
        graded: graded.length,
        average,
        passRate,
        highest: percentages.length ? Math.max(...percentages) : null,
        lowest: percentages.length ? Math.min(...percentages) : null,
      },
    };
  },

  /**
   * The proctoring report and event log for one attempt.
   *
   * No ownership check here: RLS on proctoring_reports and proctoring_events
   * already limits both to the owning teacher and admins (migrations 018 and
   * 022), so another teacher's attempt simply returns nothing.
   */
  async getProctoringReport(supabase: SupabaseClient, attemptId: string) {
    const [reportResult, eventsResult] = await Promise.all([
      supabase
        .from("proctoring_reports")
        .select("attempt_id, risk_score, summary, body, ai_generated, model, generated_at")
        .eq("attempt_id", attemptId)
        .maybeSingle(),
      supabase
        .from("proctoring_events")
        .select("kind, occurred_at, confidence, duration_seconds, severity")
        .eq("attempt_id", attemptId)
        .order("occurred_at", { ascending: true }),
    ]);

    if (reportResult.error) {
      console.error("[teacherService.getProctoringReport]", reportResult.error.message);
    }
    if (eventsResult.error) {
      console.error("[teacherService.getProctoringReport events]", eventsResult.error.message);
    }

    return {
      report: (reportResult.data ?? null) as never,
      events: (eventsResult.data ?? []) as never[],
    };
  },

};

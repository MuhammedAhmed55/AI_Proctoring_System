import { NextResponse } from "next/server";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { teacherService } from "@/lib/services/teacher.service";
import { AuthServiceError } from "@/lib/services/auth.service";
import {
  attemptDecisionSchema,
  createTestSchema,
  proctoringSettingsSchema,
  questionSchema,
  reorderQuestionsSchema,
  updateTestSchema,
} from "@/lib/validators/teacher.validators";

function errorResponse(error: unknown) {
  if (error instanceof z.ZodError) {
    return NextResponse.json(
      { message: "Invalid input", fieldErrors: z.flattenError(error).fieldErrors },
      { status: 422 },
    );
  }
  if (error instanceof AuthServiceError) {
    return NextResponse.json({ message: error.message }, { status: error.status });
  }
  console.error("[teacherController]", error);
  return NextResponse.json({ message: "Something went wrong. Please try again." }, { status: 500 });
}

/**
 * Route-level teacher gate.
 *
 * The database enforces this again — is_teacher() inside every teacher_* RPC,
 * and RLS on every exams table — so this is defence in depth, not the only
 * check. It returns the teacher's own id, which the service uses as the
 * ownership subject; the client never supplies it.
 *
 * requireRole() redirects, which is right for a page and wrong for an API call,
 * so the check is done inline here.
 */
async function guard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new AuthServiceError("Not authenticated.", 401);
  }

  const { data: isTeacher } = await supabase.rpc("is_teacher");
  if (!isTeacher) {
    throw new AuthServiceError("You do not have permission to do that.", 403);
  }

  return { supabase, teacherId: user.id };
}

export const teacherController = {
  async createTest(request: Request) {
    try {
      const { supabase } = await guard();
      const input = createTestSchema.parse(await request.json());
      // No teacher id is passed: teacher_create_test() reads auth.uid() itself.
      const test = await teacherService.createTest(supabase, input);
      return NextResponse.json({ data: test }, { status: 201 });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async updateTest(request: Request, testId: string) {
    try {
      const { supabase, teacherId } = await guard();
      const input = updateTestSchema.parse(await request.json());
      const test = await teacherService.updateTest(supabase, testId, teacherId, input);
      return NextResponse.json({ data: test });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async deleteTest(testId: string) {
    try {
      const { supabase, teacherId } = await guard();
      await teacherService.deleteTest(supabase, testId, teacherId);
      return NextResponse.json({ data: { success: true } });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async publishTest(testId: string) {
    try {
      const { supabase, teacherId } = await guard();
      const test = await teacherService.publishTest(supabase, testId, teacherId);
      return NextResponse.json({ data: test });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async unpublishTest(testId: string) {
    try {
      const { supabase, teacherId } = await guard();
      const test = await teacherService.unpublishTest(supabase, testId, teacherId);
      return NextResponse.json({ data: test });
    } catch (error) {
      return errorResponse(error);
    }
  },

  // --- questions -----------------------------------------------------

  async addQuestion(request: Request, testId: string) {
    try {
      const { supabase, teacherId } = await guard();
      const input = questionSchema.parse(await request.json());
      const question = await teacherService.addQuestion(supabase, testId, teacherId, input);
      return NextResponse.json({ data: question }, { status: 201 });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async updateQuestion(request: Request, testId: string, questionId: string) {
    try {
      const { supabase, teacherId } = await guard();
      const input = questionSchema.parse(await request.json());
      const question = await teacherService.updateQuestion(
        supabase,
        testId,
        questionId,
        teacherId,
        input,
      );
      return NextResponse.json({ data: question });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async deleteQuestion(testId: string, questionId: string) {
    try {
      const { supabase, teacherId } = await guard();
      await teacherService.deleteQuestion(supabase, testId, questionId, teacherId);
      return NextResponse.json({ data: { success: true } });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async reorderQuestions(request: Request, testId: string) {
    try {
      const { supabase, teacherId } = await guard();
      const input = reorderQuestionsSchema.parse(await request.json());
      await teacherService.reorderQuestions(supabase, testId, teacherId, input.questionIds);
      return NextResponse.json({ data: { success: true } });
    } catch (error) {
      return errorResponse(error);
    }
  },

  // --- proctoring ----------------------------------------------------

  /**
   * Record the examiner's decision on an attempt.
   *
   * The teacher id is never taken from the request: teacher_record_decision()
   * reads auth.uid(), re-checks that this teacher owns the test, and writes the
   * audit entry in the same transaction.
   */
  async recordDecision(request: Request, attemptId: string) {
    try {
      const { supabase } = await guard();
      const input = attemptDecisionSchema.parse(await request.json());
      const review = await teacherService.recordDecision(
        supabase,
        attemptId,
        input.decision,
        input.comments,
      );
      return NextResponse.json({ data: review });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async updateProctoringSettings(request: Request, testId: string) {
    try {
      const { supabase, teacherId } = await guard();
      const input = proctoringSettingsSchema.parse(await request.json());
      const settings = await teacherService.updateProctoringSettings(
        supabase,
        testId,
        teacherId,
        input,
      );
      return NextResponse.json({ data: settings });
    } catch (error) {
      return errorResponse(error);
    }
  },
};

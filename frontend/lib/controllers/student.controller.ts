import { NextResponse } from "next/server";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { studentService } from "@/lib/services/student.service";
import { AuthServiceError } from "@/lib/services/auth.service";
import { requestProctoringReport } from "@/lib/services/proctoring-report.service";

const uuid = z.uuid("Invalid id");

const startSchema = z.object({ testId: uuid });
const saveAnswerSchema = z.object({
  questionId: uuid,
  // null clears an answer, which is a legitimate thing to do mid-exam.
  optionId: uuid.nullable(),
});
const proctoringSchema = z.object({
  kind: z.enum([
    "TAB_SWITCH",
    "FULLSCREEN_EXIT",
    "CAMERA_DISABLED",
    "PHONE_DETECTED",
    "BOOK_DETECTED",
    "MULTIPLE_FACE_DETECTED",
  ]),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
/**
 * Either a specific list, or everything still unread.
 *
 * `all` exists because the top bar's panel holds only the newest few rows: a
 * button labelled "Mark all read" that silently marked the eight it happened
 * to be showing would leave the badge lit and look broken. The page's list is
 * capped at 100 for the same reason.
 */
const markReadSchema = z
  .object({ ids: z.array(uuid).max(200).optional(), all: z.boolean().optional() })
  .refine((v) => v.all === true || (v.ids?.length ?? 0) > 0, {
    message: "Provide ids, or all: true",
    path: ["ids"],
  });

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
  console.error("[studentController]", error);
  return NextResponse.json({ message: "Something went wrong. Please try again." }, { status: 500 });
}

/**
 * Route-level student gate.
 *
 * Defence in depth only: every RPC behind these routes calls assert_student()
 * and re-derives the attempt owner from auth.uid(), so an attempt id swapped
 * into the URL is refused by the database even if this check were removed.
 */
async function guard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new AuthServiceError("Not authenticated.", 401);
  }

  const { data: isStudent } = await supabase.rpc("is_student");
  if (!isStudent) {
    throw new AuthServiceError("You do not have permission to do that.", 403);
  }

  return supabase;
}

export const studentController = {
  async startAttempt(request: Request) {
    try {
      const supabase = await guard();
      const { testId } = startSchema.parse(await request.json());
      const attempt = await studentService.startAttempt(supabase, testId);
      return NextResponse.json({ data: attempt }, { status: 201 });
    } catch (error) {
      return errorResponse(error);
    }
  },

  /** Polled by the running exam to re-sync the countdown with the server. */
  async attemptState(attemptId: string) {
    try {
      const supabase = await guard();
      const state = await studentService.getAttemptState(supabase, attemptId);
      return NextResponse.json({ data: state });
    } catch (error) {
      return errorResponse(error);
    }
  },

  /** The paper, without the answer key — see student_get_paper(). */
  async paper(attemptId: string) {
    try {
      const supabase = await guard();
      const questions = await studentService.getPaper(supabase, attemptId);
      return NextResponse.json({ data: questions });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async saveAnswer(request: Request, attemptId: string) {
    try {
      const supabase = await guard();
      const input = saveAnswerSchema.parse(await request.json());
      await studentService.saveAnswer(supabase, attemptId, input.questionId, input.optionId);
      return NextResponse.json({ data: { saved: true } });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async submitAttempt(attemptId: string) {
    try {
      const supabase = await guard();
      const result = await studentService.submitAttempt(supabase, attemptId);

      // Kick off the proctoring report, but do not await it: the student has
      // finished and should not wait on a language-model call, and a
      // proctoring outage must not make a successful submission look failed.
      // Only on the first submit — a retry would regenerate needlessly.
      if (!result.already_submitted) {
        void requestProctoringReport(attemptId);
      }

      return NextResponse.json({ data: result });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async recordEvent(request: Request, attemptId: string) {
    try {
      const supabase = await guard();
      const input = proctoringSchema.parse(await request.json());
      await studentService.recordProctoringEvent(
        supabase,
        attemptId,
        input.kind,
        input.metadata ?? {},
      );
      return NextResponse.json({ data: { recorded: true } });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async markNotificationsRead(request: Request) {
    try {
      const supabase = await guard();
      const { ids, all } = markReadSchema.parse(await request.json());
      if (all) {
        const updated = await studentService.markAllNotificationsRead(supabase);
        return NextResponse.json({ data: { updated } });
      }
      await studentService.markNotificationsRead(supabase, ids ?? []);
      return NextResponse.json({ data: { updated: ids?.length ?? 0 } });
    } catch (error) {
      return errorResponse(error);
    }
  },
};

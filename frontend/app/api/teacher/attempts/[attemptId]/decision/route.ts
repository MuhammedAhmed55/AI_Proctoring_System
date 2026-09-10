import { teacherController } from "@/lib/controllers/teacher.controller";

export async function PUT(request: Request, ctx: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await ctx.params;
  return teacherController.recordDecision(request, attemptId);
}

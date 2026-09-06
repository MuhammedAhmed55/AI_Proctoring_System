import { teacherController } from "@/lib/controllers/teacher.controller";

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string; questionId: string }> },
) {
  const { id, questionId } = await ctx.params;
  return teacherController.updateQuestion(request, id, questionId);
}

export async function DELETE(
  _request: Request,
  ctx: { params: Promise<{ id: string; questionId: string }> },
) {
  const { id, questionId } = await ctx.params;
  return teacherController.deleteQuestion(id, questionId);
}

import { teacherController } from "@/lib/controllers/teacher.controller";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return teacherController.updateProctoringSettings(request, id);
}

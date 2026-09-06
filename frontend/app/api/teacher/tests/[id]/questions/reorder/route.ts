import { teacherController } from "@/lib/controllers/teacher.controller";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return teacherController.reorderQuestions(request, id);
}

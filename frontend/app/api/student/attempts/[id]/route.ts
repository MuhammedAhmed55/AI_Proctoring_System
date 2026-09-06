import { studentController } from "@/lib/controllers/student.controller";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return studentController.attemptState(id);
}

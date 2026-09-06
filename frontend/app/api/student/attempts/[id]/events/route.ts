import { studentController } from "@/lib/controllers/student.controller";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return studentController.recordEvent(request, id);
}

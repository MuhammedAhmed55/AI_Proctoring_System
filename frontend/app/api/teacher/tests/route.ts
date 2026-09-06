import { teacherController } from "@/lib/controllers/teacher.controller";

export async function POST(request: Request) {
  return teacherController.createTest(request);
}

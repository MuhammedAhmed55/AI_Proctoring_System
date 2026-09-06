import { studentController } from "@/lib/controllers/student.controller";

export async function POST(request: Request) {
  return studentController.markNotificationsRead(request);
}

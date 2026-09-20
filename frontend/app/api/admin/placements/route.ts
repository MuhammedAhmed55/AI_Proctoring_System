import { adminController } from "@/lib/controllers/admin.controller";

/**
 * Place a student in a section.
 *
 * Deliberately not the generic /api/admin/resources/section-enrollments route:
 * that one inserts a row, and a row on its own leaves the student studying
 * nothing. This calls public.admin_place_student(), which derives their core
 * subjects from the curriculum in the same transaction.
 */
export async function POST(request: Request) {
  return adminController.placeStudent(request);
}

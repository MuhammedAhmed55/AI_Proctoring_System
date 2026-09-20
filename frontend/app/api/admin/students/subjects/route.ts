import { adminController } from "@/lib/controllers/admin.controller";

/**
 * Add or remove one subject for one student, by hand.
 *
 * The exception, not the workflow — subject enrolments are derived from the
 * curriculum when a student is placed. Every use is audited as a manual
 * override, and the operation is idempotent so it cannot create duplicates.
 */
export async function POST(request: Request) {
  return adminController.setStudentSubject(request);
}

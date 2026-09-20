import { adminController } from "@/lib/controllers/admin.controller";

/**
 * Re-derive missing core subject enrolments for students already placed.
 *
 * Additive only — it never deletes an enrolment and never resolves a double
 * placement, because neither is derivable from the curriculum. See the
 * function comment in migration 029.
 */
export async function POST(request: Request) {
  return adminController.repairEnrollments(request);
}

import { adminController } from "@/lib/controllers/admin.controller";

/**
 * Saves one programme-semester curriculum as a whole.
 *
 * POST rather than PUT even though it replaces a set: there is no single URL
 * identifying "BSCS semester 3's curriculum" in this API, and inventing one
 * would imply a resource the rest of the admin surface does not have.
 */
export async function POST(request: Request) {
  return adminController.saveCurriculum(request);
}

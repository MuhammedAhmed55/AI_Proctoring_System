import { adminController } from "@/lib/controllers/admin.controller";

/**
 * Assign, replace, or vacate one teaching slot (subject + section).
 *
 * The single write path for teacher assignments. Replacement is one atomic
 * call rather than a delete plus an insert, which is what makes handing a
 * class to a new teacher safe while its tests stand.
 */
export async function POST(request: Request) {
  return adminController.assignTeacher(request);
}

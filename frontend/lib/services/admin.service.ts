import type { SupabaseClient } from "@supabase/supabase-js";

import { createAdminClient } from "@/lib/supabase/admin";
import { adminRepository } from "@/lib/repositories/admin.repository";
import { academicRepository } from "@/lib/repositories/academic.repository";
import { AuthServiceError } from "@/lib/services/auth.service";
import type {
  AssignTeacherResult,
  CurriculumSaveResult,
  SectionTeachingRow,
  SetStudentSubjectResult,
  StudentSubjectRow,
  EnrollmentHealth,
  EnrollmentRosterRow,
  PlacementResult,
  RepairResult,
  UserDetail,
  UserFilters,
} from "@/lib/types/admin";
import type {
  AssignTeacherInput,
  CreateUserInput,
  PlaceStudentInput,
  SaveCurriculumInput,
  SetStudentSubjectInput,
} from "@/lib/validators/admin.validators";
import type { Role } from "@/lib/types/auth";

/**
 * Maps Postgres errors to messages safe to show an admin. Raw messages can
 * leak schema details (constraint names, column names), so only recognised
 * shapes are surfaced.
 */
function toFriendlyError(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes("administrator privileges required")) {
    return "You do not have permission to do that.";
  }
  if (lower.includes("cannot change your own role")) {
    return "You cannot change your own role.";
  }
  if (lower.includes("cannot deactivate your own account")) {
    return "You cannot deactivate your own account.";
  }
  if (lower.includes("cannot reject your own account")) {
    return "You cannot reject your own account.";
  }
  if (lower.includes("use admin_assign_role to grant admin")) {
    return "Approve this user first, then assign the Administrator role.";
  }
  if (lower.includes("has not completed onboarding")) {
    return "This user has not completed onboarding, so there is no role to grant.";
  }
  if (lower.includes("must reference an approved")) {
    return "That user does not hold the required approved role for this assignment.";
  }
  if (lower.includes("duplicate key") || lower.includes("already exists")) {
    return "That record already exists.";
  }
  if (lower.includes("violates foreign key") && lower.includes("still referenced")) {
    return "This record is still in use and cannot be deleted.";
  }
  if (lower.includes("violates foreign key")) {
    return "A linked record could not be found.";
  }
  if (lower.includes("only pending")) {
    return "That action only applies to pending users.";
  }
  if (lower.includes("only approved")) {
    return "That action only applies to approved users.";
  }
  if (lower.includes("already been set up")) {
    return "That account already exists and has been set up.";
  }
  if (lower.includes("app_settings_") && lower.includes("valid")) {
    return "That appearance option is not recognised.";
  }
  // PostgREST resolves an RPC by its argument names, so a function the
  // application has outgrown reads as "not found" rather than as a signature
  // mismatch. Naming the migration is the only useful thing to say here — the
  // generic message sends someone looking for a bug that is not in the code.
  if (
    (lower.includes("could not find the function") ||
      lower.includes("function public.admin_update_app_settings")) &&
    lower.includes("admin_update_app_settings")
  ) {
    return (
      "The appearance settings function in the database is out of date. Apply " +
      "supabase/migrations/035_appearance_themes_fonts_motion.sql, then try again."
    );
  }
  if (lower.includes("only student or teacher can be created")) {
    return "Only students and teachers can be created here.";
  }

  // --- placement and curriculum ---
  // These are raised for the admin to act on, so unlike the cases above the
  // wording is kept close to the original rather than generalised away.
  if (lower.includes("only an approved teacher can be assigned")) {
    return "Only an approved teacher can be assigned to a subject.";
  }
  if (lower.includes("violates restrict setting") || lower.includes("restrict")) {
    return "This subject already has tests, so it cannot be left without a teacher. Assign someone else instead.";
  }
  if (lower.includes("only an approved student can be placed")) {
    return "Only an approved student can be placed in a section.";
  }
  if (lower.includes("section not found")) {
    return "That section no longer exists. Refresh and try again.";
  }
  if (lower.includes("student not found")) {
    return "That student account no longer exists. Refresh and try again.";
  }
  if (lower.includes("listed more than once")) {
    return "The same subject appears twice in this curriculum.";
  }
  if (lower.includes("unknown subject")) {
    return "One of the selected subjects no longer exists. Refresh and try again.";
  }
  if (lower.includes("programme not found") || lower.includes("program not found")) {
    return "That programme no longer exists. Refresh and try again.";
  }
  if (lower.includes("semester must be between")) {
    return "Choose a semester between 1 and 12.";
  }
  if (lower.includes("no curriculum was provided") || lower.includes("must be a list")) {
    return "The curriculum could not be read. Please try again.";
  }

  return "Something went wrong. Please try again.";
}

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) {
    console.error("[adminService]", result.error.message);
    throw new AuthServiceError(toFriendlyError(result.error.message), 400);
  }
  if (result.data === null) {
    throw new AuthServiceError("Something went wrong. Please try again.", 500);
  }
  return result.data;
}

export const adminService = {
  async getStats(supabase: SupabaseClient) {
    return unwrap(await adminRepository.getDashboardStats(supabase));
  },

  async listUsers(supabase: SupabaseClient, filters: UserFilters) {
    return unwrap(await adminRepository.listUsers(supabase, filters));
  },

  async getUserDetail(supabase: SupabaseClient, userId: string): Promise<UserDetail> {
    const profile = unwrap(await adminRepository.getUserById(supabase, userId));

    const [student, teacher] = await Promise.all([
      profile.requested_role === "STUDENT" || profile.role === "STUDENT"
        ? adminRepository.getStudentOnboarding(supabase, userId)
        : Promise.resolve({ data: null, error: null }),
      profile.requested_role === "TEACHER" || profile.role === "TEACHER"
        ? adminRepository.getTeacherOnboarding(supabase, userId)
        : Promise.resolve({ data: null, error: null }),
    ]);

    return {
      profile,
      student: (student.data as UserDetail["student"]) ?? null,
      teacher: (teacher.data as UserDetail["teacher"]) ?? null,
    };
  },

  async listAuditLogs(supabase: SupabaseClient, limit = 50, offset = 0) {
    const { data, error, count } = await adminRepository.listAuditLogs(supabase, limit, offset);
    if (error) {
      console.error("[adminService.listAuditLogs]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return { rows: data ?? [], total: count ?? 0 };
  },

  approveUser(supabase: SupabaseClient, userId: string, role?: Role) {
    return adminRepository.approveUser(supabase, userId, role).then(unwrap);
  },

  rejectUser(supabase: SupabaseClient, userId: string) {
    return adminRepository.rejectUser(supabase, userId).then(unwrap);
  },

  setUserActive(supabase: SupabaseClient, userId: string, active: boolean) {
    return adminRepository.setUserActive(supabase, userId, active).then(unwrap);
  },

  assignRole(supabase: SupabaseClient, userId: string, role: Role) {
    return adminRepository.assignRole(supabase, userId, role).then(unwrap);
  },

  /**
   * Creates a user in two stages, because only the first needs privileged
   * credentials:
   *
   *   1. The auth.users row, via the service-role client. This is the only
   *      thing the anon key cannot do. The signup trigger (migration 004)
   *      creates the matching profiles row.
   *   2. Everything else, via public.admin_create_user() called on the
   *      ADMIN'S session — so assert_admin() runs and the audit entry names
   *      the real actor.
   *
   * If stage 2 fails the auth user is deleted again, otherwise a failed
   * attempt would leave an account that can sign in but has no role and no
   * onboarding record.
   */
  async createUser(supabase: SupabaseClient, input: CreateUserInput) {
    const admin = createAdminClient();
    const blank = (value?: string) => (value && value.trim() !== "" ? value.trim() : null);

    const { data: created, error: authError } = await admin.auth.admin.createUser({
      email: input.email,
      password: input.password,
      // The administrator vouches for this address; without this the account
      // cannot sign in while "Confirm email" is enabled on the project.
      email_confirm: true,
      user_metadata: { full_name: input.fullName },
    });

    if (authError || !created?.user) {
      const message = authError?.message ?? "Could not create the account.";
      console.error("[adminService.createUser] auth:", message);
      if (/already|exists|registered|duplicate/i.test(message)) {
        throw new AuthServiceError("An account with that email already exists.", 409);
      }
      if (/password/i.test(message)) {
        throw new AuthServiceError(message, 400);
      }
      throw new AuthServiceError("Could not create the account. Please try again.", 400);
    }

    try {
      return await adminRepository
        .createUserProfile(supabase, {
          userId: created.user.id,
          role: input.role,
          fullName: input.fullName,
          status: input.status,
          phone: blank(input.phone),
          studentId: blank(input.studentId),
          departmentId: blank(input.departmentId),
          programId: blank(input.programId),
          academicSessionId: blank(input.academicSessionId),
          sectionId: blank(input.sectionId),
          employeeId: blank(input.employeeId),
          qualification: blank(input.qualification),
        })
        .then(unwrap);
    } catch (error) {
      // Roll the auth user back so the admin can simply try again.
      const { error: cleanupError } = await admin.auth.admin.deleteUser(created.user.id);
      if (cleanupError) {
        console.error(
          "[adminService.createUser] profile setup failed AND cleanup failed for",
          created.user.id,
          cleanupError.message,
        );
      }
      throw error;
    }
  },

  // --- global appearance settings ---

  async updateAppSettings(
    supabase: SupabaseClient,
    values: Record<string, string | undefined>,
  ) {
    return unwrap(await adminRepository.updateAppSettings(supabase, values));
  },

  // --- student placement ---

  /**
   * Places a student and reports how many core subjects that produced, so the
   * admin sees the derivation happen instead of having to trust it.
   */
  async placeStudent(supabase: SupabaseClient, input: PlaceStudentInput) {
    return unwrap(
      await adminRepository.placeStudent(supabase, input.studentId, input.sectionId),
    ) as PlacementResult;
  },

  async repairEnrollments(supabase: SupabaseClient, studentId?: string) {
    return unwrap(await adminRepository.repairEnrollments(supabase, studentId)) as RepairResult;
  },

  async getEnrollmentHealth(supabase: SupabaseClient) {
    return unwrap(await adminRepository.getEnrollmentHealth(supabase)) as EnrollmentHealth;
  },

  async getEnrollmentRoster(supabase: SupabaseClient) {
    const { data, error } = await adminRepository.getEnrollmentRoster(supabase);
    if (error) {
      console.error("[adminService.getEnrollmentRoster]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return (data ?? []) as EnrollmentRosterRow[];
  },

  // --- teaching slots ---

  async assignTeacher(supabase: SupabaseClient, input: AssignTeacherInput) {
    return unwrap(
      await adminRepository.assignTeacher(supabase, {
        subjectId: input.subjectId,
        sectionId: input.sectionId,
        teacherId: input.teacherId,
      }),
    ) as AssignTeacherResult;
  },

  async getSectionTeaching(supabase: SupabaseClient, sectionId: string) {
    const { data, error } = await adminRepository.getSectionTeaching(supabase, sectionId);
    if (error) {
      console.error("[adminService.getSectionTeaching]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return (data ?? []) as SectionTeachingRow[];
  },

  // --- individual student override ---

  async getStudentSubjects(supabase: SupabaseClient, studentId: string) {
    const { data, error } = await adminRepository.getStudentSubjects(supabase, studentId);
    if (error) {
      console.error("[adminService.getStudentSubjects]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return (data ?? []) as StudentSubjectRow[];
  },

  async setStudentSubject(supabase: SupabaseClient, input: SetStudentSubjectInput) {
    return unwrap(
      await adminRepository.setStudentSubject(supabase, {
        studentId: input.studentId,
        subjectId: input.subjectId,
        enrolled: input.enrolled,
      }),
    ) as SetStudentSubjectResult;
  },

  // --- curriculum ---

  /**
   * Saves a whole semester curriculum and returns what actually changed, so
   * the UI can report "3 added, 1 removed" rather than a bare "Saved" the
   * admin has to take on trust.
   */
  async saveSemesterCurriculum(
    supabase: SupabaseClient,
    input: SaveCurriculumInput,
  ): Promise<CurriculumSaveResult> {
    return unwrap(
      await adminRepository.saveSemesterCurriculum(supabase, {
        programId: input.programId,
        semesterNumber: input.semesterNumber,
        entries: input.entries,
      }),
    ) as CurriculumSaveResult;
  },

  // --- generic academic CRUD ---

  async listResource(supabase: SupabaseClient, table: string) {
    const { data, error } = await academicRepository.list(supabase, table);
    if (error) {
      console.error("[adminService.listResource]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return data ?? [];
  },

  async countResource(supabase: SupabaseClient, table: string) {
    const { count, error } = await academicRepository.count(supabase, table);
    if (error) {
      console.error("[adminService.countResource]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    return count ?? 0;
  },

  createResource(supabase: SupabaseClient, table: string, values: Record<string, unknown>) {
    return academicRepository.create(supabase, table, values).then(unwrap);
  },

  updateResource(
    supabase: SupabaseClient,
    table: string,
    id: string,
    values: Record<string, unknown>,
  ) {
    return academicRepository.update(supabase, table, id, values).then(unwrap);
  },

  async deleteResource(supabase: SupabaseClient, table: string, id: string) {
    const { error } = await academicRepository.remove(supabase, table, id);
    if (error) {
      console.error("[adminService.deleteResource]", error.message);
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
  },
};

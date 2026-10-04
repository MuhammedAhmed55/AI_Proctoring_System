import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  AuditLog,
  DashboardStats,
  PagedResult,
  UserFilters,
} from "@/lib/types/admin";
import type { Profile, Role } from "@/lib/types/auth";

/**
 * Reads run as the signed-in admin, so RLS (migration 011) is what actually
 * authorizes them — this layer adds no privilege of its own. Writes to
 * role/status go exclusively through the admin_* RPCs in migration 010.
 */
export const adminRepository = {
  async getDashboardStats(supabase: SupabaseClient) {
    return supabase.rpc("admin_dashboard_stats").single<DashboardStats>();
  },

  async listUsers(
    supabase: SupabaseClient,
    filters: UserFilters,
  ): Promise<{ data: PagedResult<Profile> | null; error: { message: string } | null }> {
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 10));
    const from = (page - 1) * pageSize;

    let query = supabase.from("profiles").select("*", { count: "exact" });

    if (filters.status) query = query.eq("status", filters.status);
    if (filters.role) query = query.eq("role", filters.role);
    if (filters.search) {
      const term = `%${filters.search}%`;
      query = query.or(`full_name.ilike.${term},email.ilike.${term}`);
    }

    const { data, error, count } = await query
      .order("created_at", { ascending: false })
      .range(from, from + pageSize - 1);

    if (error) return { data: null, error };

    return {
      data: { rows: (data ?? []) as Profile[], total: count ?? 0, page, pageSize },
      error: null,
    };
  },

  async getUserById(supabase: SupabaseClient, userId: string) {
    return supabase.from("profiles").select("*").eq("id", userId).single<Profile>();
  },

  async getStudentOnboarding(supabase: SupabaseClient, userId: string) {
    return supabase
      .from("student_onboarding_profiles")
      .select("*")
      .eq("profile_id", userId)
      .maybeSingle();
  },

  async getTeacherOnboarding(supabase: SupabaseClient, userId: string) {
    return supabase
      .from("teacher_onboarding_profiles")
      .select("*")
      .eq("profile_id", userId)
      .maybeSingle();
  },

  async listAuditLogs(supabase: SupabaseClient, limit = 50, offset = 0) {
    return supabase
      .from("audit_logs")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1)
      .returns<AuditLog[]>();
  },

  // --- privileged mutations (SECURITY DEFINER RPCs) ---

  async approveUser(supabase: SupabaseClient, userId: string, role?: Role) {
    return supabase
      .rpc("admin_approve_user", { p_user_id: userId, p_role: role ?? null })
      .single<Profile>();
  },

  async rejectUser(supabase: SupabaseClient, userId: string) {
    return supabase.rpc("admin_reject_user", { p_user_id: userId }).single<Profile>();
  },

  async setUserActive(supabase: SupabaseClient, userId: string, active: boolean) {
    return supabase
      .rpc("admin_set_user_active", { p_user_id: userId, p_active: active })
      .single<Profile>();
  },

  async assignRole(supabase: SupabaseClient, userId: string, role: Role) {
    return supabase
      .rpc("admin_assign_role", { p_user_id: userId, p_role: role })
      .single<Profile>();
  },

  /**
   * Fills in the profile of a freshly created auth user. Runs as the
   * administrator, so assert_admin() and the audit log apply — the
   * service-role client is only ever used for the auth.users row itself.
   */
  async createUserProfile(
    supabase: SupabaseClient,
    args: {
      userId: string;
      role: "STUDENT" | "TEACHER";
      fullName: string;
      status: "APPROVED" | "PENDING_APPROVAL";
      phone?: string | null;
      studentId?: string | null;
      departmentId?: string | null;
      programId?: string | null;
      academicSessionId?: string | null;
      sectionId?: string | null;
      employeeId?: string | null;
      qualification?: string | null;
    },
  ) {
    return supabase
      .rpc("admin_create_user", {
        p_user_id: args.userId,
        p_role: args.role,
        p_full_name: args.fullName,
        p_status: args.status,
        p_phone: args.phone ?? null,
        p_student_id: args.studentId ?? null,
        p_department_id: args.departmentId ?? null,
        p_program_id: args.programId ?? null,
        p_academic_session_id: args.academicSessionId ?? null,
        p_section_id: args.sectionId ?? null,
        p_employee_id: args.employeeId ?? null,
        p_qualification: args.qualification ?? null,
      })
      .single<Profile>();
  },

  // --- student placement ---

  /**
   * The single sanctioned way to place a student. Wraps
   * public.enroll_student_in_section(), so the section enrolment AND the core
   * subject enrolments are written together or not at all.
   */
  async placeStudent(supabase: SupabaseClient, studentId: string, sectionId: string) {
    return supabase.rpc("admin_place_student", {
      p_student_id: studentId,
      p_section_id: sectionId,
    });
  },

  /** Additive re-derivation of missing core enrolments. Never deletes. */
  async repairEnrollments(supabase: SupabaseClient, studentId?: string) {
    return supabase.rpc("admin_repair_student_enrollments", {
      p_student_id: studentId ?? null,
    });
  },

  async getEnrollmentHealth(supabase: SupabaseClient) {
    return supabase.rpc("admin_enrollment_health");
  },

  async getEnrollmentRoster(supabase: SupabaseClient) {
    return supabase.rpc("admin_enrollment_roster");
  },

  // --- teaching slots ---

  /**
   * The only write path for teacher assignments. Handles assign, replace and
   * vacate in one call so the UI never has to decide which of those it is
   * doing — and so a replacement is one atomic statement rather than a delete
   * plus an insert that could half-fail.
   */
  async assignTeacher(
    supabase: SupabaseClient,
    args: { subjectId: string; sectionId: string; teacherId: string | null },
  ) {
    return supabase.rpc("admin_assign_teacher", {
      p_subject_id: args.subjectId,
      p_section_id: args.sectionId,
      p_teacher_id: args.teacherId,
    });
  },

  async getSectionTeaching(supabase: SupabaseClient, sectionId: string) {
    return supabase.rpc("admin_section_teaching", { p_section_id: sectionId });
  },

  // --- individual student override ---

  async getStudentSubjects(supabase: SupabaseClient, studentId: string) {
    return supabase.rpc("admin_student_subjects", { p_student_id: studentId });
  },

  async setStudentSubject(
    supabase: SupabaseClient,
    args: { studentId: string; subjectId: string; enrolled: boolean },
  ) {
    return supabase.rpc("admin_set_student_subject", {
      p_student_id: args.studentId,
      p_subject_id: args.subjectId,
      p_enrolled: args.enrolled,
    });
  },

  // --- curriculum ---

  /**
   * Replaces one programme-semester curriculum with `entries`, atomically.
   *
   * An RPC rather than a sequence of table writes: the diff has to be one
   * transaction, and a client issuing insert/update/delete separately could
   * leave a semester half-changed with nothing recording that it happened.
   */
  async saveSemesterCurriculum(
    supabase: SupabaseClient,
    args: {
      programId: string;
      semesterNumber: number;
      entries: { subject_id: string }[];
    },
  ) {
    return supabase.rpc("admin_save_semester_curriculum", {
      p_program_id: args.programId,
      p_semester_number: args.semesterNumber,
      p_entries: args.entries,
    });
  },

  // --- global appearance settings ---

  async getAppSettings(supabase: SupabaseClient) {
    return supabase.from("app_settings").select("*").eq("id", true).single();
  },

  async updateAppSettings(
    supabase: SupabaseClient,
    values: {
      light_theme?: string;
      dark_theme?: string;
      accent?: string;
      gradient?: string;
      font?: string;
      heading_font?: string;
      motion?: string;
    },
  ) {
    // Only the fields actually being changed are sent. The function coalesces
    // a null argument to the stored value, so passing nulls was always
    // redundant — but it is not harmless: PostgREST resolves an RPC by the
    // exact set of argument NAMES in the body, so naming every parameter makes
    // every save depend on the newest signature. A deployment one migration
    // behind would then fail to change its theme, which has nothing to do with
    // the settings that migration added. Omitted parameters fall back to their
    // SQL defaults, so this matches both the old and the new signature.
    const args: Record<string, string> = {};
    if (values.light_theme) args.p_light_theme = values.light_theme;
    if (values.dark_theme) args.p_dark_theme = values.dark_theme;
    if (values.accent) args.p_accent = values.accent;
    if (values.gradient) args.p_gradient = values.gradient;
    if (values.font) args.p_font = values.font;
    if (values.heading_font) args.p_heading_font = values.heading_font;
    if (values.motion) args.p_motion = values.motion;

    return supabase.rpc("admin_update_app_settings", args).single();
  },
};

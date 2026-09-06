import type { SupabaseClient } from "@supabase/supabase-js";

import { adminRepository } from "@/lib/repositories/admin.repository";
import { academicRepository } from "@/lib/repositories/academic.repository";
import { AuthServiceError } from "@/lib/services/auth.service";
import type { UserDetail, UserFilters } from "@/lib/types/admin";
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

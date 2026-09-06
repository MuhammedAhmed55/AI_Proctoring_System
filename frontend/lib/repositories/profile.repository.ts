import type { SupabaseClient } from "@supabase/supabase-js";

import type { Profile } from "@/lib/types/auth";
import type { OnboardingInput } from "@/lib/validators/onboarding.validators";

/**
 * Thin wrapper around public.profiles reads and the submit_onboarding RPC.
 * Never writes role/status/requested_role/onboarding_completed directly —
 * those columns are not even grantable to the client; only the
 * submit_onboarding() database function (called via .rpc here) can move
 * them, and only for the currently authenticated user.
 */
export const profileRepository = {
  async getOwnProfile(supabase: SupabaseClient, userId: string) {
    return supabase.from("profiles").select("*").eq("id", userId).single<Profile>();
  },

  async submitOnboarding(supabase: SupabaseClient, input: OnboardingInput) {
    const isStudent = input.requestedRole === "STUDENT";

    return supabase
      .rpc("submit_onboarding", {
        p_requested_role: input.requestedRole,
        p_full_name: input.fullName,
        p_phone: input.phone ?? null,
        p_student_id: isStudent ? (input.studentId ?? null) : null,
        p_department: input.department ?? null,
        p_program: isStudent ? (input.program ?? null) : null,
        p_academic_session: isStudent ? (input.academicSession ?? null) : null,
        p_semester: isStudent ? (input.semester ?? null) : null,
        p_section: isStudent ? (input.section ?? null) : null,
        p_employee_id: !isStudent ? (input.employeeId ?? null) : null,
        p_qualification: !isStudent ? (input.qualification ?? null) : null,
      })
      .single<Profile>();
  },
};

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

    // Only the chosen ids are sent. The department, programme, session and
    // semester labels are resolved inside the function from section_id, so the
    // client cannot submit a combination that disagrees with itself.
    return supabase
      .rpc("submit_onboarding", {
        p_requested_role: input.requestedRole,
        p_full_name: input.fullName,
        p_phone: input.phone ?? null,
        p_student_id: isStudent ? (input.studentId ?? null) : null,
        p_section_id: isStudent ? (input.sectionId ?? null) : null,
        p_employee_id: !isStudent ? (input.employeeId ?? null) : null,
        p_qualification: !isStudent ? (input.qualification ?? null) : null,
        p_department_id: !isStudent ? (input.departmentId ?? null) : null,
        p_department: !isStudent ? (input.department ?? null) : null,
      })
      .single<Profile>();
  },

  /** Sections a student may pick during onboarding, newest session only. */
  async listOnboardingSections(supabase: SupabaseClient) {
    return supabase.rpc("onboarding_sections");
  },
};

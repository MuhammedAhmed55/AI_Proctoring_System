import type { SupabaseClient } from "@supabase/supabase-js";

import { AuthServiceError } from "@/lib/services/auth.service";
import { profileRepository } from "@/lib/repositories/profile.repository";
import type { OnboardingInput } from "@/lib/validators/onboarding.validators";
import type { OnboardingSection } from "@/lib/types/onboarding";

function toFriendlyError(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes("already been submitted")) {
    return "Your application has already been submitted.";
  }
  if (lower.includes("not authenticated")) {
    return "Your session has expired. Please sign in again.";
  }

  return "Could not submit your application. Please try again.";
}

export const onboardingService = {
  async submit(supabase: SupabaseClient, input: OnboardingInput) {
    const { data, error } = await profileRepository.submitOnboarding(supabase, input);

    if (error) {
      throw new AuthServiceError(toFriendlyError(error.message), 400);
    }
    if (!data) {
      throw new AuthServiceError("Could not submit your application. Please try again.", 500);
    }

    return data;
  },

  /**
   * Sections a student may pick during onboarding.
   *
   * Returns an empty list rather than throwing when the academic structure has
   * not been set up yet. Someone mid-onboarding should never be blocked by an
   * administrator not having created any sections — the picker says so and
   * they submit without one, to be placed by hand at approval.
   */
  async listSections(supabase: SupabaseClient): Promise<OnboardingSection[]> {
    const { data, error } = await profileRepository.listOnboardingSections(supabase);
    if (error) {
      console.error("[onboardingService.listSections]", error.message);
      return [];
    }
    return (data ?? []) as OnboardingSection[];
  },
};

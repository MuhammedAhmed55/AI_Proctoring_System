import type { SupabaseClient } from "@supabase/supabase-js";

import { AuthServiceError } from "@/lib/services/auth.service";
import { profileRepository } from "@/lib/repositories/profile.repository";
import type { OnboardingInput } from "@/lib/validators/onboarding.validators";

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
};

import type { Metadata } from "next";

import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { createClient } from "@/lib/supabase/server";
import { onboardingService } from "@/lib/services/onboarding.service";

export const metadata: Metadata = {
  title: "Complete Your Profile — ProctorAI",
};

export default async function OnboardingPage() {
  const supabase = await createClient();

  // Loaded here rather than fetched from the wizard: the list is small, it does
  // not change while somebody fills a form in, and a server read means the
  // section step has its options the moment it is reached instead of showing a
  // spinner halfway through onboarding.
  const sections = await onboardingService.listSections(supabase);

  return <OnboardingWizard sections={sections} />;
}

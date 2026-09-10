import type { Metadata } from "next";

import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";

export const metadata: Metadata = {
  title: "Complete Your Profile — ProctorAI",
};

export default function OnboardingPage() {
  return <OnboardingWizard />;
}

import type { Metadata } from "next";

import { OnboardingFlow } from "@/components/auth/onboarding-flow";

export const metadata: Metadata = {
  title: "Complete Your Profile — ProctorAI",
};

export default function OnboardingPage() {
  return <OnboardingFlow />;
}

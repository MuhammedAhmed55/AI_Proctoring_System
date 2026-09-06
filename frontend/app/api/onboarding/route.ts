import { onboardingController } from "@/lib/controllers/onboarding.controller";

export async function POST(request: Request) {
  return onboardingController.submit(request);
}

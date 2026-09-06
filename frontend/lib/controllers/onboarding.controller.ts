import { NextResponse } from "next/server";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { onboardingService } from "@/lib/services/onboarding.service";
import { AuthServiceError } from "@/lib/services/auth.service";
import { onboardingSchema } from "@/lib/validators/onboarding.validators";

export const onboardingController = {
  async submit(request: Request) {
    try {
      const body = await request.json();
      const input = onboardingSchema.parse(body);
      const supabase = await createClient();
      const profile = await onboardingService.submit(supabase, input);
      return NextResponse.json(
        { data: { profile, redirectTo: "/pending-approval" } },
        { status: 200 },
      );
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { message: "Invalid input", fieldErrors: z.flattenError(error).fieldErrors },
          { status: 422 },
        );
      }
      if (error instanceof AuthServiceError) {
        return NextResponse.json({ message: error.message }, { status: error.status });
      }
      return NextResponse.json(
        { message: "Something went wrong. Please try again." },
        { status: 500 },
      );
    }
  },
};

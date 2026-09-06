import { NextResponse } from "next/server";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { authService, AuthServiceError } from "@/lib/services/auth.service";
import { resolveDestination } from "@/lib/services/session.service";
import { loginSchema, registerSchema } from "@/lib/validators/auth.validators";

function errorResponse(error: unknown) {
  if (error instanceof z.ZodError) {
    return NextResponse.json(
      { message: "Invalid input", fieldErrors: z.flattenError(error).fieldErrors },
      { status: 422 },
    );
  }
  if (error instanceof AuthServiceError) {
    return NextResponse.json({ message: error.message }, { status: error.status });
  }
  return NextResponse.json({ message: "Something went wrong. Please try again." }, { status: 500 });
}

export const authController = {
  async register(request: Request) {
    try {
      const body = await request.json();
      const input = registerSchema.parse(body);
      const supabase = await createClient();
      const result = await authService.register(supabase, input);
      return NextResponse.json(
        { data: { ...result, redirectTo: "/onboarding" } },
        { status: 201 },
      );
    } catch (error) {
      return errorResponse(error);
    }
  },

  async login(request: Request) {
    try {
      const body = await request.json();
      const input = loginSchema.parse(body);
      const supabase = await createClient();
      const result = await authService.login(supabase, input);
      const redirectTo = resolveDestination({
        isAuthenticated: true,
        userId: result.userId,
        email: result.email,
        profile: result.profile,
      });
      return NextResponse.json({ data: { ...result, redirectTo } }, { status: 200 });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async logout() {
    try {
      const supabase = await createClient();
      await authService.logout(supabase);
      return NextResponse.json({ data: { success: true } }, { status: 200 });
    } catch (error) {
      return errorResponse(error);
    }
  },
};

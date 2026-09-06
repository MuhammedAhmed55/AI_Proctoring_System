import type { SupabaseClient } from "@supabase/supabase-js";

import { authRepository } from "@/lib/repositories/auth.repository";
import { profileRepository } from "@/lib/repositories/profile.repository";
import type { LoginInput, RegisterInput } from "@/lib/validators/auth.validators";

export class AuthServiceError extends Error {
  constructor(
    message: string,
    public status: number = 400,
  ) {
    super(message);
    this.name = "AuthServiceError";
  }
}

/** Maps raw Supabase Auth errors to messages safe to show a user. */
function toFriendlyError(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes("already registered") || lower.includes("already exists")) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (lower.includes("invalid login credentials") || lower.includes("invalid_credentials")) {
    return "Incorrect email or password.";
  }
  if (lower.includes("password") && lower.includes("weak")) {
    return "Please choose a stronger password.";
  }
  if (lower.includes("rate limit")) {
    return "Too many attempts. Please wait a moment and try again.";
  }

  return "Something went wrong. Please try again.";
}

export const authService = {
  async register(supabase: SupabaseClient, input: RegisterInput) {
    const { data, error } = await authRepository.signUp(supabase, input.email, input.password);

    if (error) {
      console.error("[authService.register] Supabase error:", error.message, error.status);
      throw new AuthServiceError(toFriendlyError(error.message), error.status ?? 400);
    }
    if (!data.user) {
      throw new AuthServiceError("Something went wrong. Please try again.", 500);
    }

    return { userId: data.user.id, email: data.user.email ?? input.email };
  },

  async login(supabase: SupabaseClient, input: LoginInput) {
    const { data, error } = await authRepository.signInWithPassword(
      supabase,
      input.email,
      input.password,
    );

    if (error) {
      console.error("[authService.login] Supabase error:", error.message, error.status);
      throw new AuthServiceError(toFriendlyError(error.message), error.status ?? 400);
    }

    const { data: profile, error: profileError } = await profileRepository.getOwnProfile(
      supabase,
      data.user.id,
    );

    if (profileError || !profile) {
      console.error("[authService.login] Profile load error:", profileError?.message);
      throw new AuthServiceError(
        "Signed in, but your profile could not be loaded. Please try again.",
        500,
      );
    }

    return { userId: data.user.id, email: data.user.email ?? input.email, profile };
  },

  async logout(supabase: SupabaseClient) {
    const { error } = await authRepository.signOut(supabase);
    if (error) {
      throw new AuthServiceError("Could not sign out. Please try again.", 500);
    }
  },
};

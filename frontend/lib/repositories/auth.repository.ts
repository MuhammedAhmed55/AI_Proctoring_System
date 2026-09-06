import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Thin wrapper around Supabase Auth calls. No business logic here — only
 * direct Supabase SDK calls, so the service layer stays testable and the
 * SDK's exact call shape is isolated to one place.
 */
export const authRepository = {
  async signUp(supabase: SupabaseClient, email: string, password: string) {
    return supabase.auth.signUp({ email, password });
  },

  async signInWithPassword(supabase: SupabaseClient, email: string, password: string) {
    return supabase.auth.signInWithPassword({ email, password });
  },

  async signOut(supabase: SupabaseClient) {
    return supabase.auth.signOut();
  },

  async getUser(supabase: SupabaseClient) {
    return supabase.auth.getUser();
  },
};

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { profileRepository } from "@/lib/repositories/profile.repository";
import type { AuthState, Profile, Role } from "@/lib/types/auth";

/**
 * Reads the current request's auth state (Server Components, Route
 * Handlers, Server Actions only — proxy.ts uses its own request-bound
 * client, see lib/supabase/middleware.ts, but funnels into the same
 * resolveDestination() below).
 */
export async function getAuthState(): Promise<AuthState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { isAuthenticated: false, userId: null, email: null, profile: null };
  }

  const { data: profile } = await profileRepository.getOwnProfile(supabase, user.id);

  return {
    isAuthenticated: true,
    userId: user.id,
    email: user.email ?? null,
    profile: profile ?? null,
  };
}

/**
 * The single source of truth for "where should this user be right now."
 * Used by proxy.ts for route protection and by pages that redirect after
 * an action (e.g. login, onboarding submission) — never duplicate this
 * decision tree elsewhere.
 */
export function resolveDestination(state: AuthState): string {
  if (!state.isAuthenticated) return "/login";

  const profile = state.profile;
  if (!profile || profile.status === "ONBOARDING_REQUIRED") return "/onboarding";
  if (profile.status !== "APPROVED") return "/pending-approval";

  switch (profile.role) {
    case "ADMIN":
      return "/admin";
    case "TEACHER":
      return "/teacher";
    case "STUDENT":
      return "/student";
    default:
      // APPROVED with no role should never happen (role is only set
      // alongside status=APPROVED by the future admin-approval function),
      // but fail safe rather than send them somewhere protected.
      return "/pending-approval";
  }
}

/**
 * Server-side guard for a role-gated page. proxy.ts already redirects, but
 * page-level enforcement is deliberate defense in depth: a matcher change
 * or refactor must not silently expose a dashboard. RLS remains the final
 * authority on the data itself.
 */
export async function requireRole(role: Role): Promise<Profile> {
  const state = await getAuthState();
  const profile = state.profile;

  if (!profile || profile.status !== "APPROVED" || profile.role !== role) {
    redirect(resolveDestination(state));
  }

  return profile;
}

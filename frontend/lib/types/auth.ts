/**
 * Mirrors the public.app_role enum (supabase/migrations/001_create_enums.sql).
 * ADMIN is never assignable by the application — see profiles.role docs.
 */
export type Role = "ADMIN" | "TEACHER" | "STUDENT";

/** The subset of Role a user may request during onboarding. */
export type RequestedRole = "STUDENT" | "TEACHER";

/** Mirrors the public.account_status enum. */
export type AccountStatus =
  | "ONBOARDING_REQUIRED"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "INACTIVE";

/** Row shape of public.profiles. */
export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  requested_role: RequestedRole | null;
  role: Role | null;
  status: AccountStatus;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

/** Everything a request handler needs to make an authorization decision. */
export interface AuthState {
  isAuthenticated: boolean;
  userId: string | null;
  email: string | null;
  profile: Profile | null;
}

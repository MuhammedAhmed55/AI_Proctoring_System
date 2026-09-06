import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * Service-role Supabase client. It bypasses RLS entirely, so its use is
 * deliberately confined to the ONE operation the anon key cannot perform:
 * creating and deleting rows in auth.users.
 *
 * Application data is never written through this client. Admin-provisioned
 * profiles are filled in by public.admin_create_user() (migration 014) called
 * with the administrator's own session, so assert_admin() and the audit log
 * still apply exactly as they do for every other privileged action.
 *
 * The `server-only` import above makes this a build error if it is ever
 * imported from a Client Component, and SUPABASE_SERVICE_ROLE_KEY has no
 * NEXT_PUBLIC_ prefix so it is never inlined into the browser bundle.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    // Thrown rather than silently degraded: without this key the create-user
    // flow cannot work, and the admin needs to know why instead of seeing a
    // generic failure.
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not configured. Add it to .env.local " +
        "(Supabase project settings > API > service_role) to create users from the admin panel.",
    );
  }

  return createSupabaseClient(url, serviceRoleKey, {
    auth: {
      // A machine client: never persist or refresh a session, and never read
      // one from storage.
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/** True when the server is configured to provision users. */
export function canCreateUsers() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

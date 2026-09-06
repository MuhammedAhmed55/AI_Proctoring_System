import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

/**
 * Supabase client for use in Server Components, Route Handlers and Server
 * Actions. Reads/writes the session via Next.js's cookie store. Must be
 * created fresh per request — never cached or shared across requests.
 *
 * Uses only the anon key. The service-role key must never be loaded here
 * or anywhere reachable from a Client Component.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component render, where cookies can't be
            // written. Safe to ignore because proxy.ts refreshes the
            // session on every request.
          }
        },
      },
    },
  );
}

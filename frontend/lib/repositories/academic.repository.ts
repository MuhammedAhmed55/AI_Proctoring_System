import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Generic CRUD over the academic/assignment reference tables. These are plain
 * records with no privilege meaning (unlike profiles.role), so RLS in
 * migration 011 — write only when public.is_admin() — is the authorization,
 * rather than a bespoke RPC per entity.
 */
export const academicRepository = {
  async list(supabase: SupabaseClient, table: string, orderBy = "created_at") {
    return supabase.from(table).select("*").order(orderBy, { ascending: true });
  },

  /** Head-only count — used by the dashboard, which needs totals, not rows. */
  async count(supabase: SupabaseClient, table: string) {
    return supabase.from(table).select("id", { count: "exact", head: true });
  },

  async create(supabase: SupabaseClient, table: string, values: Record<string, unknown>) {
    return supabase.from(table).insert(values).select("*").single();
  },

  async update(
    supabase: SupabaseClient,
    table: string,
    id: string,
    values: Record<string, unknown>,
  ) {
    return supabase.from(table).update(values).eq("id", id).select("*").single();
  },

  async remove(supabase: SupabaseClient, table: string, id: string) {
    return supabase.from(table).delete().eq("id", id);
  },
};

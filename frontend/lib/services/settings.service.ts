import { unstable_cache, revalidateTag } from "next/cache";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { DEFAULT_SETTINGS, normalizeSettings, type AppSettings } from "@/lib/types/settings";

export const APP_SETTINGS_TAG = "app-settings";

/**
 * Appearance settings are read on every page — including the signed-out
 * marketing and login pages — so this deliberately uses a plain anon client
 * with no cookie store. A cookie read here would opt every route into dynamic
 * rendering and make unstable_cache illegal (cached scopes may not touch
 * cookies). The row is world-readable by design; see migration 013.
 */
function publicClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

async function readAppSettings(): Promise<AppSettings> {
  // Not configured yet (fresh clone, no .env.local): render the default theme
  // rather than crashing the whole app in the root layout.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return DEFAULT_SETTINGS;
  }

  try {
    const { data, error } = await publicClient()
      .from("app_settings")
      // `*` rather than a column list, deliberately. Naming a column that does
      // not exist yet fails the whole request, so a deployment running the app
      // before migration 035 is applied would lose its theme entirely rather
      // than just the two new settings. normalizeSettings() fills in whatever
      // is absent, so the older shape degrades to "no display font, standard
      // motion" instead of to the default theme.
      .select("*")
      .eq("id", true)
      .maybeSingle();

    if (error || !data) {
      // Migration 013 may not have been applied yet. The app must still boot.
      if (error) console.error("[settingsService] falling back to defaults:", error.message);
      return DEFAULT_SETTINGS;
    }

    return normalizeSettings(data);
  } catch (error) {
    console.error("[settingsService] falling back to defaults:", error);
    return DEFAULT_SETTINGS;
  }
}

/**
 * One database read per revalidation rather than per request, so adding the
 * theme to the root layout doesn't cost a round trip on every page view.
 * Invalidated by invalidateAppSettings() when an admin saves.
 */
export const getAppSettings = unstable_cache(readAppSettings, ["app-settings"], {
  tags: [APP_SETTINGS_TAG],
});

/**
 * Drops the cached settings immediately. `{ expire: 0 }` rather than the
 * "max" profile because the admin who just saved must see the change on the
 * next request, not a stale value served while it revalidates in background.
 */
export function invalidateAppSettings() {
  revalidateTag(APP_SETTINGS_TAG, { expire: 0 });
}

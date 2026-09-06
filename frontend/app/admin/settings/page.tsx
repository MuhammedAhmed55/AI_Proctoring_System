import type { Metadata } from "next";
import { Bell, Info, Lock } from "lucide-react";

import { AppearanceSettings } from "@/components/admin/appearance-settings";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { EmptyState } from "@/components/shared/empty-state";
import {
  DensitySetting,
  SettingGroup,
  SettingRow,
  SidebarSetting,
} from "@/components/admin/settings-panels";
import { PREVIEW_FONT_CLASSES } from "@/lib/fonts";
import { requireRole } from "@/lib/services/session.service";
import { getAppSettings } from "@/lib/services/settings.service";

export const metadata: Metadata = { title: "Settings — ProctorAI Admin" };

/**
 * Appearance is global: theme presets, accent, gradient, and font live in
 * public.app_settings and apply to every visitor, including signed-out ones.
 * Only an administrator can change them — the RPC behind the save re-checks
 * is_admin() server-side, so a student or teacher calling the endpoint
 * directly gets a 403.
 *
 * Density and sidebar stay per-device in localStorage; they describe one
 * person's screen, not the institution's brand. Notifications and Security
 * are reported rather than toggled — there is no backend for them, and a
 * switch that silently does nothing is worse than an honest read-only panel.
 */
export default async function AdminSettingsPage() {
  const [profile, settings] = await Promise.all([requireRole("ADMIN"), getAppSettings()]);

  return (
    <>
      <PageHeader
        title="Settings"
        description="Appearance for the whole application, your own console preferences, and the security posture this deployment runs with."
      />

      <Section title="General" description="Application and account information">
        <SettingGroup>
          <SettingRow title="Application" description="The product this console administers">
            <span className="text-sm font-medium">ProctorAI</span>
          </SettingRow>
          <SettingRow title="Signed in as" description={profile.email}>
            <span className="text-sm font-medium">{profile.full_name || "Administrator"}</span>
          </SettingRow>
          <SettingRow title="Role" description="Determines everything you can reach in this console">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
              <Info className="size-3.5" strokeWidth={2} aria-hidden />
              Administrator
            </span>
          </SettingRow>
        </SettingGroup>
      </Section>

      <Section
        title="Appearance"
        description="Applies to every user of the application, signed in or not"
      >
        {/* Every family's CSS variable is defined here — and only here — so
            each font option can be previewed in its real typeface. */}
        <div className={`rounded-lg border border-border bg-card p-5 ${PREVIEW_FONT_CLASSES}`}>
          <AppearanceSettings settings={settings} />
        </div>
      </Section>

      <Section title="Console preferences" description="Saved in this browser, just for you">
        <SettingGroup>
          <SettingRow
            title="Interface density"
            description="Compact tightens spacing throughout the admin console."
          >
            <DensitySetting />
          </SettingRow>
          <SettingRow
            title="Sidebar"
            description="Collapse the sidebar to icons to give tables more room."
          >
            <SidebarSetting />
          </SettingRow>
        </SettingGroup>
      </Section>

      <Section title="Notifications" description="Alerts for administrative events">
        <EmptyState
          icon={Bell}
          title="Notification delivery isn't configured"
          description="This deployment has no notification service or preference storage yet. Pending approvals surface on the dashboard in the meantime."
          variant="block"
        />
      </Section>

      <Section
        title="Security"
        description="Enforced by the database — not switchable from this console"
      >
        <SettingGroup>
          <SecurityRow
            title="Row level security"
            detail="Every admin table is RLS-protected and writable only when is_admin() passes."
          />
          <SecurityRow
            title="Privileged actions"
            detail="Approvals, rejections, role changes, user creation, and appearance changes all run through SECURITY DEFINER functions that re-check your role server-side."
          />
          <SecurityRow
            title="Self-modification guard"
            detail="You cannot change your own role, reject your own account, or deactivate yourself."
          />
          <SecurityRow
            title="Service-role key"
            detail="Held server-side only, used solely to create the auth record for a new user. It is never sent to the browser."
          />
          <SecurityRow
            title="Audit log"
            detail="Append-only. No client role holds insert, update, or delete on it — not even an administrator."
          />
        </SettingGroup>
      </Section>
    </>
  );
}

function SecurityRow({ title, detail }: { title: string; detail: string }) {
  return (
    <SettingRow title={title} description={detail}>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-emerald-700 dark:text-emerald-400">
        <Lock className="size-3.5" strokeWidth={2} aria-hidden />
        Enforced
      </span>
    </SettingRow>
  );
}

import type { Metadata } from "next";
import { Bell, Info, Lock } from "lucide-react";

import { PageHeader } from "@/components/admin/page-header";
import { Section } from "@/components/admin/section";
import { EmptyState } from "@/components/admin/empty-state";
import {
  AccentSetting,
  DensitySetting,
  SettingGroup,
  SettingRow,
  SidebarSetting,
  ThemeSetting,
} from "@/components/admin/settings-panels";
import { requireRole } from "@/lib/services/session.service";

export const metadata: Metadata = { title: "Settings — ProctorAI Admin" };

/**
 * Appearance is the only section with writable settings, because it's the only
 * one the current architecture can honour: colour scheme goes through the
 * existing next-themes provider, and accent/density/sidebar are per-device
 * display state. Notifications and Security are reported, not toggled — there
 * is no settings table, and a switch that silently does nothing is worse than
 * an honest read-only panel.
 */
export default async function AdminSettingsPage() {
  const profile = await requireRole("ADMIN");

  return (
    <>
      <PageHeader
        title="Settings"
        description="Appearance preferences and the security posture this deployment is running with."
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

      <Section title="Appearance" description="Applies to this browser only">
        <SettingGroup>
          <SettingRow
            title="Colour scheme"
            description="Follow your operating system, or pick one explicitly."
          >
            <ThemeSetting />
          </SettingRow>
          <SettingRow
            title="Accent colour"
            description="Used for primary actions, links, and the active navigation item."
          >
            <AccentSetting />
          </SettingRow>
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
            detail="Approvals, rejections, and role changes run through SECURITY DEFINER functions that re-check your role server-side."
          />
          <SecurityRow
            title="Self-modification guard"
            detail="You cannot change your own role, reject your own account, or deactivate yourself."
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

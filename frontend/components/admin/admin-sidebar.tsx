"use client";

import {
  BookOpen,
  ClipboardList,
  LayoutDashboard,
  Network,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";

import { AppSidebar, type NavGroup, type NavItem } from "@/components/shared/app-sidebar";
import type { Profile } from "@/lib/types/auth";

/** Admin navigation. The sidebar itself is shared — see AppSidebar. */
const GROUPS: NavGroup[] = [
  {
    label: "Manage",
    items: [
      { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
      { href: "/admin/users", label: "Users", icon: Users },
      { href: "/admin/academic", label: "Academic", icon: Network },
      { href: "/admin/subjects", label: "Subjects", icon: BookOpen },
      { href: "/admin/assignments", label: "Assignments", icon: ClipboardList },
      { href: "/admin/audit-logs", label: "Audit logs", icon: ScrollText },
    ],
  },
  {
    label: "System",
    items: [{ href: "/admin/settings", label: "Settings", icon: Settings }],
  },
];

/** Shortcuts repeated in the footer menu, where a signed-in user looks for them. */
const ACCOUNT_ITEMS: NavItem[] = [
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminSidebar({ profile }: { profile: Profile }) {
  return (
    <AppSidebar
      homeHref="/admin"
      roleLabel="Administrator"
      brandIcon={ShieldCheck}
      groups={GROUPS}
      profile={profile}
      accountItems={ACCOUNT_ITEMS}
    />
  );
}

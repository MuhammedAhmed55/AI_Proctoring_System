"use client";

import {
  BarChart3,
  BookOpen,
  ClipboardList,
  FileBarChart,
  GraduationCap,
  LayoutDashboard,
  Layers,
  UserCircle,
} from "lucide-react";

import { AppSidebar, type NavGroup } from "@/components/shared/app-sidebar";
import type { Profile } from "@/lib/types/auth";

/**
 * Teacher navigation. Deliberately the same component the admin console uses —
 * only the items differ, so collapse behaviour, active states, the mobile sheet
 * and the footer stay identical across roles.
 */
export const TEACHER_NAV: NavGroup[] = [
  {
    label: "Teaching",
    items: [
      { href: "/teacher", label: "Dashboard", icon: LayoutDashboard, exact: true },
      { href: "/teacher/subjects", label: "My subjects", icon: BookOpen },
      { href: "/teacher/sections", label: "My sections", icon: Layers },
      { href: "/teacher/tests", label: "Tests", icon: ClipboardList },
    ],
  },
  {
    label: "Insights",
    items: [
      { href: "/teacher/results", label: "Results", icon: FileBarChart },
      { href: "/teacher/reports", label: "Reports", icon: BarChart3 },
      { href: "/teacher/analytics", label: "Analytics", icon: GraduationCap },
    ],
  },
  {
    label: "Account",
    items: [{ href: "/teacher/profile", label: "Profile", icon: UserCircle }],
  },
];

export function TeacherSidebar({ profile }: { profile: Profile }) {
  return (
    <AppSidebar
      homeHref="/teacher"
      roleLabel="Teacher"
      brandIcon={GraduationCap}
      groups={TEACHER_NAV}
      profile={profile}
      // The same Account rows, repeated in the footer menu where a
      // signed-in user reaches for their own profile.
      accountItems={TEACHER_NAV.find((g) => g.label === "Account")?.items ?? []}
    />
  );
}

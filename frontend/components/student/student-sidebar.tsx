"use client";

import {
  BellRing,
  BookOpen,
  CalendarClock,
  FileBarChart,
  LayoutDashboard,
  MonitorPlay,
  UserCircle,
} from "lucide-react";

import { AppSidebar, type NavGroup } from "@/components/shared/app-sidebar";
import type { Profile } from "@/lib/types/auth";

/**
 * Student navigation. Same component the admin and teacher consoles use — only
 * the items differ, so the collapse behaviour, active states, mobile sheet and
 * footer are identical across all three roles.
 */
export const STUDENT_NAV: NavGroup[] = [
  {
    label: "Exams",
    items: [
      { href: "/student", label: "Dashboard", icon: LayoutDashboard, exact: true },
      { href: "/student/subjects", label: "My subjects", icon: BookOpen },
      { href: "/student/tests", label: "My tests", icon: CalendarClock },
      { href: "/student/results", label: "Results", icon: FileBarChart },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/student/notifications", label: "Notifications", icon: BellRing },
      { href: "/student/profile", label: "Profile", icon: UserCircle },
    ],
  },
];

export function StudentSidebar({ profile }: { profile: Profile }) {
  return (
    <AppSidebar
      homeHref="/student"
      roleLabel="Student"
      brandIcon={MonitorPlay}
      groups={STUDENT_NAV}
      profile={profile}
      // The same Account rows, repeated in the footer menu where a
      // signed-in user reaches for their own profile.
      accountItems={STUDENT_NAV.find((g) => g.label === "Account")?.items ?? []}
    />
  );
}

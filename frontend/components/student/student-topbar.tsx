"use client";

import { AppTopbar } from "@/components/shared/app-topbar";

const TITLES = [
  { prefix: "/student/subjects", title: "My subjects" },
  { prefix: "/student/tests", title: "My tests" },
  { prefix: "/student/results", title: "Results" },
  { prefix: "/student/notifications", title: "Notifications" },
  { prefix: "/student/profile", title: "Profile" },
];

export function StudentTopbar() {
  return (
    <AppTopbar homeHref="/student" homeTitle="Dashboard" titles={TITLES} fallback="Student" />
  );
}

"use client";

import { AppTopbar } from "@/components/shared/app-topbar";

const TITLES = [
  { prefix: "/teacher/subjects", title: "My subjects" },
  { prefix: "/teacher/sections", title: "My sections" },
  { prefix: "/teacher/tests/create", title: "New test" },
  { prefix: "/teacher/tests", title: "Tests" },
  { prefix: "/teacher/results", title: "Results" },
  { prefix: "/teacher/reports", title: "Reports" },
  { prefix: "/teacher/analytics", title: "Analytics" },
  { prefix: "/teacher/profile", title: "Profile" },
];

export function TeacherTopbar() {
  return (
    <AppTopbar homeHref="/teacher" homeTitle="Dashboard" titles={TITLES} fallback="Teacher" />
  );
}

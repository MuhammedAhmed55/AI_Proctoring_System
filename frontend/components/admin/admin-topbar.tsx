"use client";

import { AppTopbar } from "@/components/shared/app-topbar";

const TITLES = [
  { prefix: "/admin/users", title: "Users" },
  { prefix: "/admin/academic", title: "Academic" },
  { prefix: "/admin/subjects", title: "Subjects" },
  { prefix: "/admin/assignments", title: "Assignments" },
  { prefix: "/admin/audit-logs", title: "Audit logs" },
  { prefix: "/admin/settings", title: "Settings" },
];

export function AdminTopbar() {
  return (
    <AppTopbar homeHref="/admin" homeTitle="Dashboard" titles={TITLES} fallback="Admin" />
  );
}

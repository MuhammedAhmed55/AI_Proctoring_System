"use client";

import { ADMIN_NAV } from "@/components/admin/admin-sidebar";
import { AppTopbar } from "@/components/shared/app-topbar";

export function AdminTopbar() {
  // No notification centre for admins - there is no /admin/notifications
  // route, and a bell that leads nowhere would be decoration.
  return <AppTopbar groups={ADMIN_NAV} />;
}

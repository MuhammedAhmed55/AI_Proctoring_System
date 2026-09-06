import type { Metadata } from "next";

import { PageHeader } from "@/components/admin/page-header";
import { UsersTable } from "@/components/admin/users-table";
import { createClient } from "@/lib/supabase/server";
import { adminService } from "@/lib/services/admin.service";
import type { AccountStatus, Role } from "@/lib/types/auth";

export const metadata: Metadata = { title: "Users — ProctorAI Admin" };

const STATUSES: AccountStatus[] = [
  "ONBOARDING_REQUIRED",
  "PENDING_APPROVAL",
  "APPROVED",
  "REJECTED",
  "INACTIVE",
];
const ROLES: Role[] = ["ADMIN", "TEACHER", "STUDENT"];

function parse<T extends string>(value: string | undefined, allowed: T[]): T | undefined {
  return value && (allowed as string[]).includes(value) ? (value as T) : undefined;
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const one = (k: string) => (Array.isArray(params[k]) ? params[k][0] : params[k]);

  const filters = {
    search: one("search") || undefined,
    status: parse(one("status"), STATUSES),
    role: parse(one("role"), ROLES),
    page: Number(one("page")) || 1,
    pageSize: Number(one("pageSize")) || 10,
  };

  const supabase = await createClient();
  const result = await adminService.listUsers(supabase, filters);

  return (
    <>
      <PageHeader
        title="Users"
        description="Review applications, approve or reject accounts, and manage roles."
      />

      <UsersTable
        rows={result.rows}
        total={result.total}
        page={result.page}
        pageSize={result.pageSize}
        search={filters.search ?? ""}
        status={filters.status ?? ""}
        role={filters.role ?? ""}
      />
    </>
  );
}

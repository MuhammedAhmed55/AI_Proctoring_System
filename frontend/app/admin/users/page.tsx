import type { Metadata } from "next";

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
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Users</h1>
        <p className="text-muted-foreground">
          Review applications, approve or reject accounts, and manage roles.
        </p>
      </header>

      <UsersTable
        rows={result.rows}
        total={result.total}
        page={result.page}
        pageSize={result.pageSize}
        search={filters.search ?? ""}
        status={filters.status ?? ""}
        role={filters.role ?? ""}
      />
    </div>
  );
}

import type { Metadata } from "next";

import { CreateUserDialog } from "@/components/admin/create-user-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { UsersTable } from "@/components/admin/users-table";
import { createClient } from "@/lib/supabase/server";
import { canCreateUsers } from "@/lib/supabase/admin";
import { adminService } from "@/lib/services/admin.service";
import type {
  AcademicSession,
  Department,
  Program,
  Section,
  Semester,
} from "@/lib/types/admin";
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

  // The academic lists feed the create-user form, so a new account can be
  // placed in a real department/section at the moment it is created.
  const [result, departments, programs, sessions, semesters, sections] = await Promise.all([
    adminService.listUsers(supabase, filters),
    adminService.listResource(supabase, "departments"),
    adminService.listResource(supabase, "programs"),
    adminService.listResource(supabase, "academic_sessions"),
    adminService.listResource(supabase, "semesters"),
    adminService.listResource(supabase, "sections"),
  ]);

  const programList = programs as Program[];
  const sessionList = sessions as AcademicSession[];
  const semesterList = semesters as Semester[];

  const sectionLabel = (section: Section) => {
    const semester = semesterList.find((s) => s.id === section.semester_id);
    const program = programList.find((p) => p.id === semester?.program_id);
    const session = sessionList.find((s) => s.id === semester?.academic_session_id);
    return `${program?.code ?? "—"} · ${session?.name ?? "—"} · Sem ${semester?.number ?? "—"} · ${section.name}`;
  };

  return (
    <>
      <PageHeader
        title="Users"
        description="Review applications, approve or reject accounts, and manage roles."
        actions={
          canCreateUsers() ? (
            <CreateUserDialog
              options={{
                departments: (departments as Department[]).map((d) => ({
                  value: d.id,
                  label: `${d.name} (${d.code})`,
                })),
                programs: programList.map((p) => ({
                  value: p.id,
                  label: `${p.name} (${p.code})`,
                })),
                sessions: sessionList.map((s) => ({ value: s.id, label: s.name })),
                sections: (sections as Section[]).map((s) => ({
                  value: s.id,
                  label: sectionLabel(s),
                })),
              }}
            />
          ) : (
            // Creating an account needs the service-role key, which is a
            // server-side secret. Say so plainly rather than showing a button
            // that always fails.
            <p className="max-w-xs text-xs text-muted-foreground text-pretty">
              Set <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> in the server
              environment to create users from here.
            </p>
          )
        }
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

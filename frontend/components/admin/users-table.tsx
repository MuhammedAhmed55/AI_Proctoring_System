"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { MoreHorizontal, Users as UsersIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, type Column } from "@/components/shared/data-table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { IdentityCell } from "@/components/shared/user-avatar";
import { RoleCell, StatusPill } from "@/components/admin/status-pill";
import { FormAlert } from "@/components/auth/form-parts";
import type { Profile, Role } from "@/lib/types/auth";

/** Base UI treats "" as "no selection", so the all-values option needs a token. */
const ALL = "__all__";

interface UsersTableProps {
  rows: Profile[];
  total: number;
  page: number;
  pageSize: number;
  search: string;
  status: string;
  role: string;
}

interface PendingAction {
  row: Profile;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: "destructive" | "default";
  run: () => void;
}

export function UsersTable({ rows, total, page, pageSize, search, status, role }: UsersTableProps) {
  const router = useRouter();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [searchInput, setSearchInput] = useState(search);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  // Debounce search so every keystroke isn't a navigation.
  useEffect(() => {
    if (searchInput === search) return;
    const t = setTimeout(() => setParam({ search: searchInput || null, page: null }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  function setParam(next: Record<string, string | number | null>) {
    const sp = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(next)) {
      if (value === null || value === "") sp.delete(key);
      else sp.set(key, String(value));
    }
    startTransition(() => router.push(`/admin/users?${sp.toString()}`));
  }

  async function act(url: string, body: Record<string, unknown>, userId: string) {
    setError(null);
    setBusyId(userId);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message ?? "Something went wrong. Please try again.");
        return;
      }
      startTransition(() => router.refresh());
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setBusyId(null);
    }
  }

  const columns: Column<Profile>[] = [
    {
      key: "user",
      header: "User",
      skeleton: "identity",
      cell: (row) => <IdentityCell name={row.full_name} email={row.email} seed={row.id} />,
    },
    {
      key: "role",
      header: "Role",
      skeleton: "text",
      hideOnMobile: true,
      cell: (row) =>
        row.role ? (
          <RoleCell role={row.role} />
        ) : row.requested_role ? (
          <span className="text-sm text-muted-foreground">
            Requested: {row.requested_role.toLowerCase()}
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">—</span>
        ),
    },
    {
      key: "status",
      header: "Status",
      skeleton: "pill",
      cell: (row) => <StatusPill status={row.status} />,
    },
    {
      key: "created",
      header: "Registered",
      skeleton: "text",
      hideOnMobile: true,
      cell: (row) => (
        <span className="text-sm whitespace-nowrap text-muted-foreground">
          {new Date(row.created_at).toLocaleDateString(undefined, {
            day: "2-digit",
            month: "short",
            year: "numeric",
          })}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "w-14 text-right",
      skeleton: "actions",
      cell: (row) => (
        <RowActions
          row={row}
          busy={busyId === row.id}
          act={act}
          onConfirm={setPendingAction}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {error && <FormAlert message={error} />}

      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        loading={isPending}
        total={total}
        page={page}
        pageSize={pageSize}
        onPageChange={(p) => setParam({ page: p })}
        onPageSizeChange={(s) => setParam({ pageSize: s, page: null })}
        search={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Search by name or email..."
        onRefresh={() => startTransition(() => router.refresh())}
        emptyIcon={UsersIcon}
        emptyTitle="No users found"
        emptyDescription="No accounts match these filters. Try clearing the search or status filter."
        filters={
          <>
            <FilterSelect
              value={status}
              onChange={(v) => setParam({ status: v || null, page: null })}
              label="Status"
              options={[
                ["PENDING_APPROVAL", "Pending"],
                ["APPROVED", "Active"],
                ["ONBOARDING_REQUIRED", "Onboarding"],
                ["REJECTED", "Rejected"],
                ["INACTIVE", "Inactive"],
              ]}
            />
            <FilterSelect
              value={role}
              onChange={(v) => setParam({ role: v || null, page: null })}
              label="Role"
              options={[
                ["ADMIN", "Admin"],
                ["TEACHER", "Teacher"],
                ["STUDENT", "Student"],
              ]}
            />
          </>
        }
      />

      <ConfirmDialog
        open={pendingAction !== null}
        onOpenChange={(next) => !next && setPendingAction(null)}
        title={pendingAction?.title ?? ""}
        description={pendingAction?.description ?? ""}
        confirmLabel={pendingAction?.confirmLabel ?? "Confirm"}
        tone={pendingAction?.tone ?? "destructive"}
        onConfirm={() => {
          pendingAction?.run();
          setPendingAction(null);
        }}
      />
    </div>
  );
}

function FilterSelect({
  value,
  onChange,
  label,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  options: [string, string][];
}) {
  const items = [
    { value: ALL, label: `All ${label.toLowerCase()}` },
    ...options.map(([v, l]) => ({ value: v, label: l })),
  ];

  return (
    <Select
      items={items}
      value={value === "" ? ALL : value}
      onValueChange={(next) => onChange(next === ALL ? "" : ((next as string | null) ?? ""))}
    >
      <SelectTrigger aria-label={`Filter by ${label.toLowerCase()}`} className="h-9 min-w-36 data-[size=default]:h-9">
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function RowActions({
  row,
  busy,
  act,
  onConfirm,
}: {
  row: Profile;
  busy: boolean;
  act: (url: string, body: Record<string, unknown>, userId: string) => void;
  onConfirm: (action: PendingAction) => void;
}) {
  const isPending = row.status === "PENDING_APPROVAL";
  const isApproved = row.status === "APPROVED";
  const isInactive = row.status === "INACTIVE";
  const isRejected = row.status === "REJECTED";

  const who = row.full_name || row.email;
  const setRole = (r: Role) => act("/api/admin/users/role", { userId: row.id, role: r }, row.id);

  return (
    <div className="flex justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-9 sm:size-7"
              disabled={busy}
              aria-label={`Actions for ${who}`}
            />
          }
        >
          <MoreHorizontal className="size-4" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem render={<Link href={`/admin/users/${row.id}`} />}>
            View details
          </DropdownMenuItem>

          {(isPending || isRejected) && row.requested_role && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => act("/api/admin/users/approve", { userId: row.id }, row.id)}
              >
                Approve as {row.requested_role.toLowerCase()}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  act(
                    "/api/admin/users/approve",
                    {
                      userId: row.id,
                      role: row.requested_role === "STUDENT" ? "TEACHER" : "STUDENT",
                    },
                    row.id,
                  )
                }
              >
                Approve as {row.requested_role === "STUDENT" ? "teacher" : "student"}
              </DropdownMenuItem>
            </>
          )}

          {isPending && (
            <DropdownMenuItem
              variant="destructive"
              onClick={() =>
                onConfirm({
                  row,
                  title: "Reject this application?",
                  description: `${who} will be marked as rejected and will not gain access. You can approve them later.`,
                  confirmLabel: "Reject application",
                  run: () => act("/api/admin/users/reject", { userId: row.id }, row.id),
                })
              }
            >
              Reject application
            </DropdownMenuItem>
          )}

          {(isApproved || isInactive) && (
            <>
              <DropdownMenuSeparator />
              {row.role !== "STUDENT" && (
                <DropdownMenuItem onClick={() => setRole("STUDENT")}>
                  Change role to Student
                </DropdownMenuItem>
              )}
              {row.role !== "TEACHER" && (
                <DropdownMenuItem onClick={() => setRole("TEACHER")}>
                  Change role to Teacher
                </DropdownMenuItem>
              )}
              {row.role !== "ADMIN" && (
                <DropdownMenuItem
                  onClick={() =>
                    onConfirm({
                      row,
                      title: "Grant administrator access?",
                      description: `${who} will gain full administrative control, including user management and academic structure.`,
                      confirmLabel: "Make administrator",
                      tone: "default",
                      run: () => setRole("ADMIN"),
                    })
                  }
                >
                  Make administrator
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant={isApproved ? "destructive" : "default"}
                onClick={() => {
                  if (!isApproved) {
                    act("/api/admin/users/active", { userId: row.id, active: true }, row.id);
                    return;
                  }
                  onConfirm({
                    row,
                    title: "Deactivate this account?",
                    description: `${who} will be signed out and blocked from signing in until reactivated.`,
                    confirmLabel: "Deactivate account",
                    run: () =>
                      act("/api/admin/users/active", { userId: row.id, active: false }, row.id),
                  });
                }}
              >
                {isApproved ? "Deactivate account" : "Activate account"}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

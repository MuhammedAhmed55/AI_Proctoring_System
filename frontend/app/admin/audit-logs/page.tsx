import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ScrollText } from "lucide-react";

import { formatWhen } from "@/components/admin/activity-list";
import { EmptyState } from "@/components/admin/empty-state";
import { PageHeader } from "@/components/admin/page-header";
import { createClient } from "@/lib/supabase/server";
import { adminService } from "@/lib/services/admin.service";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Audit logs — ProctorAI Admin" };

const PAGE_SIZE = 25;

const ACTION_STYLES: Record<string, string> = {
  USER_APPROVED: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  USER_ACTIVATED: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  USER_REJECTED: "bg-destructive/12 text-destructive",
  USER_DEACTIVATED: "bg-destructive/12 text-destructive",
  DELETED: "bg-destructive/12 text-destructive",
  UNASSIGNED: "bg-destructive/12 text-destructive",
  USER_ROLE_CHANGED: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
  UPDATED: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
  CREATED: "bg-sky-500/12 text-sky-700 dark:text-sky-400",
  ASSIGNED: "bg-sky-500/12 text-sky-700 dark:text-sky-400",
};

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const raw = Array.isArray(params.page) ? params.page[0] : params.page;
  const page = Math.max(1, Number(raw) || 1);

  const supabase = await createClient();
  const { rows, total } = await adminService.listAuditLogs(
    supabase,
    PAGE_SIZE,
    (page - 1) * PAGE_SIZE,
  );

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const first = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const last = Math.min(page * PAGE_SIZE, total);

  return (
    <>
      <PageHeader
        title="Audit logs"
        description="Every administrative change, recorded automatically. This log is append-only — it cannot be edited or deleted from the application."
      />

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {rows.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title="No activity recorded yet"
            description="Approvals, role changes, and academic edits will be listed here as they happen."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40">
                    <Th>Who</Th>
                    <Th>Action</Th>
                    <Th className="hidden md:table-cell">What</Th>
                    <Th className="hidden sm:table-cell">Entity</Th>
                    <Th className="text-right">When</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-b border-border last:border-0">
                      <td className="max-w-[14rem] truncate px-4 py-3 font-medium">
                        {row.actor_email ?? "System"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap",
                            ACTION_STYLES[row.action] ?? "bg-muted text-muted-foreground",
                          )}
                        >
                          {row.action.replace(/_/g, " ").toLowerCase()}
                        </span>
                      </td>
                      <td className="hidden max-w-sm truncate px-4 py-3 text-muted-foreground md:table-cell">
                        {row.summary ?? "—"}
                      </td>
                      <td className="hidden px-4 py-3 text-muted-foreground sm:table-cell">
                        {row.entity_type}
                      </td>
                      <td
                        className="px-4 py-3 text-right whitespace-nowrap text-muted-foreground"
                        title={new Date(row.created_at).toLocaleString()}
                      >
                        {formatWhen(row.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">
                Showing <span className="font-medium text-foreground">{first}</span>
                {"–"}
                <span className="font-medium text-foreground">{last}</span> of{" "}
                <span className="font-medium text-foreground">{total}</span> entries
              </p>
              <nav aria-label="Pagination" className="flex items-center gap-2">
                <PageLink page={page - 1} disabled={page <= 1} label="Previous">
                  <ChevronLeft className="size-4" aria-hidden />
                  Previous
                </PageLink>
                <span className="text-xs text-muted-foreground tabular-nums">
                  Page {page} of {pageCount}
                </span>
                <PageLink page={page + 1} disabled={page >= pageCount} label="Next">
                  Next
                  <ChevronRight className="size-4" aria-hidden />
                </PageLink>
              </nav>
            </div>
          </>
        )}
      </div>
    </>
  );
}

function Th({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <th
      scope="col"
      className={cn(
        "px-4 py-2.5 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase",
        className,
      )}
    >
      {children}
    </th>
  );
}

function PageLink({
  page,
  disabled,
  label,
  children,
}: {
  page: number;
  disabled: boolean;
  label: string;
  children: React.ReactNode;
}) {
  const className =
    "inline-flex h-8 items-center gap-1 rounded-full border border-border px-3 text-sm transition-colors";

  if (disabled) {
    return (
      <span aria-disabled className={cn(className, "cursor-not-allowed opacity-50")}>
        {children}
      </span>
    );
  }

  return (
    <Link
      href={`/admin/audit-logs?page=${page}`}
      aria-label={`${label} page`}
      className={cn(
        className,
        "outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
      )}
    >
      {children}
    </Link>
  );
}

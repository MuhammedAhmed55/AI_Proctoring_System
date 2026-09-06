import Link from "next/link";

import { IdentityCell } from "@/components/admin/user-avatar";
import { RoleCell, StatusPill } from "@/components/admin/status-pill";
import { formatWhen } from "@/components/admin/activity-list";
import { EmptyState } from "@/components/admin/empty-state";
import { UserPlus } from "lucide-react";
import type { Profile } from "@/lib/types/auth";

/**
 * A list, not a table and not a stack of cards — the dashboard only needs
 * enough of each account to decide whether to open it.
 */
export function RecentUsers({ rows }: { rows: Profile[] }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={UserPlus}
        title="No accounts yet"
        description="New registrations will appear here as they arrive."
        variant="block"
      />
    );
  }

  return (
    <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
      {rows.map((row) => (
        <li key={row.id}>
          <Link
            href={`/admin/users/${row.id}`}
            className="flex items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
          >
            <div className="min-w-0 flex-1">
              <IdentityCell name={row.full_name} email={row.email} seed={row.id} />
            </div>
            <div className="hidden shrink-0 sm:block">
              {row.role ? (
                <RoleCell role={row.role} />
              ) : (
                <span className="text-sm text-muted-foreground">
                  {row.requested_role ? `Requested ${row.requested_role.toLowerCase()}` : "—"}
                </span>
              )}
            </div>
            <StatusPill status={row.status} />
            <time
              dateTime={row.created_at}
              title={new Date(row.created_at).toLocaleString()}
              className="hidden w-16 shrink-0 text-right text-xs text-muted-foreground md:block"
            >
              {formatWhen(row.created_at)}
            </time>
          </Link>
        </li>
      ))}
    </ul>
  );
}

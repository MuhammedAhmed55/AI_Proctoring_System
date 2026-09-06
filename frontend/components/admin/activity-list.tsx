import { Activity } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import type { AuditLog } from "@/lib/types/admin";
import { cn, formatWhen } from "@/lib/utils";

/** Colour-codes the dot by outcome so the feed can be scanned, not read. */
const ACTION_DOTS: Record<string, string> = {
  USER_APPROVED: "bg-emerald-500",
  USER_ACTIVATED: "bg-emerald-500",
  USER_REJECTED: "bg-destructive",
  USER_DEACTIVATED: "bg-destructive",
  DELETED: "bg-destructive",
  UNASSIGNED: "bg-destructive",
  USER_ROLE_CHANGED: "bg-amber-500",
  UPDATED: "bg-amber-500",
  CREATED: "bg-sky-500",
  ASSIGNED: "bg-sky-500",
};

export function ActivityList({ rows }: { rows: AuditLog[] }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Activity}
        title="No activity yet"
        description="Approvals, role changes, and academic edits will be recorded here as they happen."
        variant="block"
      />
    );
  }

  return (
    <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
      {rows.map((row) => (
        <li key={row.id} className="flex items-start gap-3 px-4 py-3">
          <span
            aria-hidden
            className={cn(
              "mt-1.5 size-2 shrink-0 rounded-full",
              ACTION_DOTS[row.action] ?? "bg-muted-foreground",
            )}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="truncate text-sm">{row.summary ?? row.action.replace(/_/g, " ")}</p>
            <p className="truncate text-xs text-muted-foreground">
              {row.actor_email ?? "System"} · {row.entity_type}
            </p>
          </div>
          <time
            dateTime={row.created_at}
            title={new Date(row.created_at).toLocaleString()}
            className="shrink-0 text-xs whitespace-nowrap text-muted-foreground"
          >
            {formatWhen(row.created_at)}
          </time>
        </li>
      ))}
    </ul>
  );
}

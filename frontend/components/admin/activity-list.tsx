import { Activity } from "lucide-react";

import type { AuditLog } from "@/lib/types/admin";

export function formatWhen(iso: string) {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const mins = Math.round(diffMs / 60000);

  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;

  return date.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

export function ActivityList({ rows }: { rows: AuditLog[] }) {
  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card/40 px-6 py-14 text-center">
        <span className="flex size-11 items-center justify-center rounded-full bg-muted">
          <Activity className="size-5 text-muted-foreground" strokeWidth={1.75} />
        </span>
        <div className="flex flex-col gap-1">
          <p className="font-medium">No activity yet</p>
          <p className="max-w-sm text-sm text-muted-foreground text-pretty">
            Approvals, role changes, and academic edits will be recorded here as they happen.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ul className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
      {rows.map((row) => (
        <li
          key={row.id}
          className="flex items-start justify-between gap-4 border-b border-border px-4 py-3 last:border-0"
        >
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="truncate text-sm">{row.summary ?? row.action.replace(/_/g, " ")}</p>
            <p className="truncate text-xs text-muted-foreground">
              {row.actor_email ?? "System"} · {row.entity_type}
            </p>
          </div>
          <time
            dateTime={row.created_at}
            title={new Date(row.created_at).toLocaleString()}
            className="shrink-0 text-xs text-muted-foreground"
          >
            {formatWhen(row.created_at)}
          </time>
        </li>
      ))}
    </ul>
  );
}

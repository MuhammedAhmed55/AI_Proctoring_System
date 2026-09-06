import type { LucideIcon } from "lucide-react";

export interface OverviewItem {
  label: string;
  value: number | null;
  icon: LucideIcon;
  /** Explains a null value rather than showing a misleading zero. */
  note?: string;
}

/**
 * A compact figure grid. These numbers matter, but not enough to each get a
 * card — that was the main source of the old dashboard's clutter.
 */
export function SystemOverview({ items }: { items: OverviewItem[] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3 lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="flex flex-col gap-1.5 bg-card p-4">
          <dt className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <item.icon className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
            <span className="truncate">{item.label}</span>
          </dt>
          <dd className="text-xl font-semibold tabular-nums">
            {item.value === null ? (
              <span className="text-muted-foreground" title={item.note}>
                —
              </span>
            ) : (
              item.value.toLocaleString()
            )}
          </dd>
          {item.note && <p className="text-[11px] text-muted-foreground">{item.note}</p>}
        </div>
      ))}
    </dl>
  );
}

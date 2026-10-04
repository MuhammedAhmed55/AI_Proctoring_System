import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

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
export function SystemOverview({
  items,
  className,
}: {
  items: OverviewItem[];
  /** Column overrides for a set that does not divide into four. */
  className?: string;
}) {
  return (
    // The hairlines between cells are the container's own background showing
    // through a 1px gap, so an incomplete last row is not empty space — it is
    // a slab of border colour. The column counts therefore have to divide the
    // number of items exactly; there is no CSS that makes a short final row
    // fill itself. Two and four both divide four, which is what every caller
    // of the default passes. A set of a different size overrides via
    // `className` and owns the same rule.
    <dl
      className={cn(
        "grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:grid-cols-4",
        className,
      )}
    >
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

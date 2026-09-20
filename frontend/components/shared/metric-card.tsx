import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

interface MetricCardProps {
  label: string;
  /** null renders an em dash — used where the backing module doesn't exist yet. */
  value: number | null;
  icon: LucideIcon;
  /** Real, derived context only (e.g. "2 awaiting approval"). Never invented. */
  hint?: string;
  href?: string;
  highlight?: boolean;
}

/**
 * The ONLY card in the admin module. Reserved for the dashboard's headline
 * metrics — everything else uses Section, lists, or tables.
 *
 * Three of them are the steady state. A fourth appears only when students need
 * attention, so the row stays calm when nothing is wrong and the exception is
 * unmissable when something is.
 */
export function MetricCard({
  label,
  value,
  icon: Icon,
  hint,
  href,
  highlight,
}: MetricCardProps) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-lg",
            highlight ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
          )}
        >
          <Icon className="size-4" strokeWidth={1.75} aria-hidden />
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <p
          className={cn(
            "text-3xl font-semibold tracking-tight tabular-nums",
            value === null && "text-muted-foreground",
          )}
        >
          {value === null ? "—" : value.toLocaleString()}
        </p>
        {hint && <p className="text-xs text-muted-foreground text-pretty">{hint}</p>}
      </div>
    </>
  );

  const shell = cn(
    "flex h-full flex-col justify-between gap-6 rounded-xl border border-border bg-card p-5 transition-colors",
    href && "hover:border-primary/40 focus-visible:border-primary/40",
  );

  return href ? (
    <Link
      href={href}
      className={cn(
        shell,
        "outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={shell}>{body}</div>
  );
}

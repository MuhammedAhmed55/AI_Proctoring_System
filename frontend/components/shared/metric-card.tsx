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
 * The hierarchy is deliberate and reads in one pass: quiet label, then the
 * number at display size as the single thing the eye lands on, then the
 * sentence that qualifies it. The icon is a small marker in the corner, not a
 * second focal point competing with the figure.
 *
 * Orange appears only on a card that is flagged. A row where every card is
 * accented says nothing; one accented card in three says exactly where to
 * look.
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
      <div className="flex items-start justify-between gap-3">
        <span className="text-[13px] font-medium text-muted-foreground">{label}</span>
        <span
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors duration-(--duration-fast)",
            highlight
              ? "bg-primary/12 text-primary"
              : "bg-muted text-muted-foreground group-hover/metric:text-foreground",
          )}
        >
          <Icon className="size-3.5" strokeWidth={1.75} aria-hidden />
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <p
          className={cn(
            "text-[2rem] leading-none font-semibold tracking-[-0.02em] tabular-nums",
            value === null && "text-muted-foreground",
          )}
        >
          {value === null ? "—" : value.toLocaleString()}
        </p>
        {hint && (
          <p className="text-xs leading-relaxed text-muted-foreground text-pretty">{hint}</p>
        )}
      </div>
    </>
  );

  const shell = cn(
    "group/metric flex h-full flex-col justify-between gap-7 rounded-xl border bg-card p-5",
    "transition-[border-color,box-shadow] duration-(--duration-base) ease-(--ease-entrance)",
    highlight ? "border-primary/30" : "border-border/70",
    // Only a card you can open reacts to the cursor. A hover state on a static
    // card promises an interaction that is not there.
    href && "hover:border-primary/45 hover:shadow-raised focus-visible:border-primary/45",
  );

  return href ? (
    <Link
      href={href}
      className={cn(shell, "outline-none focus-visible:ring-3 focus-visible:ring-ring/50")}
    >
      {body}
    </Link>
  ) : (
    <div className={shell}>{body}</div>
  );
}

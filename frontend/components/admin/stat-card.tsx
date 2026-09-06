import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  /** null renders an em dash — used where the backing module doesn't exist yet. */
  value: number | null;
  icon: LucideIcon;
  note?: string;
  href?: string;
  highlight?: boolean;
}

export function StatCard({ label, value, icon: Icon, note, href, highlight }: StatCardProps) {
  const body = (
    <div
      className={cn(
        "flex h-full flex-col gap-3 rounded-xl border bg-card p-5 transition-colors",
        highlight ? "border-primary/40" : "border-border",
        href && "hover:border-primary/50",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">{label}</span>
        <Icon className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
      </div>
      <p
        className={cn(
          "text-3xl font-bold tabular-nums",
          value === null && "text-muted-foreground",
        )}
      >
        {value === null ? "—" : value.toLocaleString()}
      </p>
      {note && <p className="text-xs text-muted-foreground text-pretty">{note}</p>}
    </div>
  );

  return href ? (
    <Link href={href} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  );
}

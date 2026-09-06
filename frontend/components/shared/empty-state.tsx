import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  /** "inline" sits inside a table cell; "block" stands alone on a page. */
  variant?: "inline" | "block";
  className?: string;
}

/**
 * Compact and intentional. The previous empty states used py-16 and swallowed
 * most of the viewport — this stays around 12rem tall so the surrounding
 * toolbar and table headers remain the dominant elements.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  variant = "inline",
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 px-6 text-center",
        variant === "inline" ? "py-10" : "rounded-lg border border-dashed border-border py-12",
        className,
      )}
    >
      <span className="flex size-10 items-center justify-center rounded-full bg-muted">
        <Icon className="size-[18px] text-muted-foreground" strokeWidth={1.75} aria-hidden />
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">{title}</p>
        {description && (
          <p className="max-w-sm text-sm text-muted-foreground text-pretty">{description}</p>
        )}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

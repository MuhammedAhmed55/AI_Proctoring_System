import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface SectionProps {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * A titled content block. Deliberately borderless — the heading and spacing
 * carry the grouping, so we don't wrap every piece of information in a card.
 * Cards are reserved for the dashboard's headline metrics.
 */
export function Section({ title, description, action, children, className }: SectionProps) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div className="flex items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          {/* font-sans overrides the global display face for h2: these are
              structural labels at 14px inside dense console pages, and a display
              serif at that size is a legibility cost with no editorial gain. */}
          <h2 className="font-sans text-sm font-semibold tracking-tight">{title}</h2>
          {description && (
            <p className="truncate text-xs text-muted-foreground">{description}</p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/** Hairline-separated list used for activity feeds and compact record lists. */
export function SectionList({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <ul className={cn("flex flex-col divide-y divide-border rounded-lg border border-border", className)}>
      {children}
    </ul>
  );
}

import type { ReactNode } from "react";

import { Reveal } from "@/components/marketing/reveal";
import { cn } from "@/lib/utils";

/**
 * The shared furniture of the marketing page.
 *
 * One container width, one section rhythm, one heading scale. Sections differ
 * by composition — what is inside them — not by inventing their own gutters and
 * type sizes, which is what made the old page feel like eight templates stacked
 * on top of each other.
 */

/** 1152px, gutters that grow with the viewport. Every section uses it. */
export function Container({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mx-auto w-full max-w-6xl px-5 sm:px-8", className)}>{children}</div>
  );
}

export function Section({
  id,
  children,
  className,
}: {
  id?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={cn("scroll-mt-20 py-12 sm:py-16", className)}>
      {children}
    </section>
  );
}

/**
 * The small tracked label above a heading.
 *
 * Monospace, because every other small label in this product — telemetry,
 * timestamps, the search shortcut — is monospace. It is the house voice for
 * "this is a machine-readable detail", not decoration.
 */
export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="font-mono text-[11px] font-medium tracking-[0.18em] text-primary uppercase">
      {children}
    </p>
  );
}

export function SectionIntro({
  eyebrow,
  title,
  lead,
  align = "center",
  className,
}: {
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  align?: "center" | "start";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-xl",
        className,
      )}
    >
      <Reveal>
        <Eyebrow>{eyebrow}</Eyebrow>
      </Reveal>
      <Reveal delay={60}>
        <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{title}</h2>
      </Reveal>
      {lead && (
        <Reveal delay={120}>
          <p className="text-base text-muted-foreground text-pretty sm:text-lg">{lead}</p>
        </Reveal>
      )}
    </div>
  );
}

/**
 * The window chrome every product preview sits in.
 *
 * A single frame component rather than one per preview: the previews are
 * different screens of the same application, and they should look like it. The
 * `label` is the route being shown, which is also what stops a preview from
 * being read as a generic illustration.
 */
export function AppFrame({
  label,
  children,
  className,
  bodyClassName,
}: {
  label: string;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border/80 bg-card shadow-overlay",
        className,
      )}
    >
      <div className="flex items-center gap-3 border-b border-border/60 bg-muted/40 px-3 py-2.5">
        <span className="flex gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-foreground/15" />
          <span className="size-2.5 rounded-full bg-foreground/15" />
          <span className="size-2.5 rounded-full bg-foreground/15" />
        </span>
        <span className="min-w-0 flex-1 truncate rounded-md bg-background/60 px-2.5 py-1 text-center font-mono text-[11px] text-muted-foreground">
          {label}
        </span>
        {/* Balances the traffic lights so the address label stays optically
            centred without a grid. */}
        <span className="w-[42px]" aria-hidden />
      </div>
      <div className={cn("relative", bodyClassName)}>{children}</div>
    </div>
  );
}

/**
 * A status dot.
 *
 * `pulse` is reserved for one thing on the page at a time — a genuinely live
 * signal. A page where four dots pulse at once has no live signal, only noise.
 */
export function Dot({
  tone = "ok",
  pulse = false,
  className,
}: {
  tone?: "ok" | "warn" | "alert" | "idle";
  pulse?: boolean;
  className?: string;
}) {
  const color = {
    ok: "bg-emerald-500",
    warn: "bg-amber-500",
    alert: "bg-destructive",
    idle: "bg-muted-foreground/40",
  }[tone];

  return (
    <span className={cn("relative flex size-2 shrink-0", className)} aria-hidden>
      {pulse && (
        <span
          className={cn(
            "absolute inline-flex size-full animate-ping rounded-full opacity-70 motion-reduce:hidden",
            color,
          )}
        />
      )}
      <span className={cn("relative inline-flex size-2 rounded-full", color)} />
    </span>
  );
}

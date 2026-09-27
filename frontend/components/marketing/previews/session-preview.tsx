import { Check, Circle, Maximize2, ScanFace, ShieldAlert, Timer } from "lucide-react";

import { AppFrame, Dot } from "@/components/marketing/primitives";
import { cn } from "@/lib/utils";

/**
 * The student's exam session, as the landing page's product shot.
 *
 * Every label here is one this application actually produces. The checks are
 * the proctoring panel's own vocabulary (components/exam/proctoring-status.tsx)
 * and the two flagged events are real violation kinds. Nothing claims identity
 * matching, audio analysis, or a detection score, because the system does none
 * of those — a product shot that promises capabilities the build does not have
 * is a bug that ships to every visitor.
 */

/** A face landmark mesh, drawn to read as tracking rather than as a portrait. */
export function LandmarkMesh({ className }: { className?: string }) {
  const points: [number, number][] = [
    [46, 34], [60, 30], [74, 33],
    [46, 46], [60, 44], [74, 46],
    [38, 40], [82, 40],
    [60, 54], [60, 64], [53, 68], [67, 68],
    [48, 82], [60, 78], [72, 82], [60, 88],
    [33, 58], [87, 58],
    [30, 46], [34, 76], [44, 96], [60, 104], [76, 96], [86, 76], [90, 46],
  ];

  const links: [number, number][][] = [
    [[46, 34], [60, 30]], [[60, 30], [74, 33]],
    [[46, 46], [60, 44]], [[60, 44], [74, 46]],
    [[38, 40], [46, 34]], [[82, 40], [74, 33]],
    [[46, 34], [46, 46]], [[74, 33], [74, 46]],
    [[60, 44], [60, 54]], [[60, 54], [60, 64]],
    [[60, 64], [53, 68]], [[60, 64], [67, 68]],
    [[53, 68], [48, 82]], [[67, 68], [72, 82]],
    [[48, 82], [60, 78]], [[60, 78], [72, 82]],
    [[48, 82], [60, 88]], [[60, 88], [72, 82]],
    [[33, 58], [46, 46]], [[87, 58], [74, 46]],
    [[30, 46], [33, 58]], [[33, 58], [34, 76]], [[34, 76], [44, 96]],
    [[44, 96], [60, 104]], [[60, 104], [76, 96]], [[76, 96], [86, 76]],
    [[86, 76], [90, 46]], [[90, 46], [87, 58]],
    [[30, 46], [38, 40]], [[90, 46], [82, 40]],
  ];

  return (
    <svg viewBox="0 0 120 130" className={className} aria-hidden>
      {links.map(([[x1, y1], [x2, y2]], i) => (
        <line
          key={i}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="currentColor"
          strokeWidth="0.55"
          strokeOpacity="0.3"
        />
      ))}
      {points.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.5" fill="currentColor" fillOpacity="0.95" />
      ))}
    </svg>
  );
}

const CHECKS: { label: string; state: "ok" | "alert" }[] = [
  { label: "Face visible", state: "ok" },
  { label: "Looking at screen", state: "ok" },
  { label: "One person in frame", state: "ok" },
  { label: "No phone or book detected", state: "ok" },
];

const EVENTS: { label: string; at: string; tone: "warn" | "alert" }[] = [
  { label: "Phone detected", at: "18:42", tone: "alert" },
  { label: "Tab switch", at: "11:07", tone: "warn" },
];

const OPTIONS = [
  { key: "A", label: "First normal form", selected: false },
  { key: "B", label: "Second normal form", selected: false },
  { key: "C", label: "Third normal form", selected: true },
  { key: "D", label: "Boyce–Codd normal form", selected: false },
];

export function SessionPreview({ className }: { className?: string }) {
  return (
    <AppFrame label="proctorai — CS310 · Quiz 2 · in progress" className={className}>
      <div className="grid gap-px bg-border/50 md:grid-cols-[1fr_17rem] lg:grid-cols-[1fr_19rem]">
        {/* ---- the exam itself ------------------------------------------ */}
        <div className="min-w-0 bg-card p-4 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">Quiz 2 — Normalisation</p>
              <p className="truncate text-xs text-muted-foreground">CS310 · Database Systems</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 rounded-lg border border-border/70 bg-muted/40 px-2 py-1">
              <Timer className="size-3.5 text-muted-foreground" aria-hidden />
              <span className="font-mono text-xs tabular-nums">24:18</span>
            </div>
          </div>

          {/* Progress through the paper. Static, but it is the same bar the
              attempt screen draws. */}
          <div className="mt-4 flex items-center gap-3">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full w-[60%] rounded-full bg-primary" />
            </div>
            <span className="font-mono text-[11px] text-muted-foreground">6/10</span>
          </div>

          <div className="mt-5 rounded-lg border border-border/70 p-4">
            <p className="text-sm font-medium text-pretty">
              Which normal form eliminates transitive dependencies on the primary key?
            </p>
            <ul className="mt-3.5 flex flex-col gap-2">
              {OPTIONS.map((option) => (
                <li
                  key={option.key}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm",
                    option.selected
                      ? "border-primary/50 bg-primary/5 font-medium"
                      : "border-border/70 text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded-full border",
                      option.selected ? "border-primary bg-primary" : "border-border",
                    )}
                    aria-hidden
                  >
                    {option.selected && (
                      <Check className="size-2.5 text-primary-foreground" strokeWidth={3} />
                    )}
                  </span>
                  <span className="truncate">{option.label}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-4 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Maximize2 className="size-3" aria-hidden />
              Fullscreen locked
            </span>
            <span className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
              Next question
            </span>
          </div>
        </div>

        {/* ---- the proctoring panel ------------------------------------- */}
        <div className="flex min-w-0 flex-col gap-4 bg-card p-4">
          <div className="flex items-center gap-2">
            <Dot tone="ok" pulse />
            <span className="text-xs font-medium">Proctoring active</span>
          </div>

          {/* Camera tile. The sweep is the one continuously moving thing in
              the hero, and it stops for prefers-reduced-motion. */}
          <div className="relative mx-auto aspect-[4/3] w-full max-w-64 overflow-hidden rounded-lg border border-border/70 bg-muted/50 md:max-w-none">
            <div className="absolute inset-0 flex items-center justify-center text-primary">
              <LandmarkMesh className="h-[86%] w-auto" />
            </div>
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 h-px bg-primary/70 shadow-[0_0_10px_1px_var(--primary)] motion-safe:animate-[sweep_4.5s_ease-in-out_infinite] motion-reduce:top-1/2"
            />
            {(
              [
                "left-2 top-2 border-l border-t",
                "right-2 top-2 border-r border-t",
                "bottom-2 left-2 border-b border-l",
                "bottom-2 right-2 border-b border-r",
              ] as const
            ).map((corner) => (
              <span
                key={corner}
                aria-hidden
                className={cn("absolute size-3 rounded-[1px] border-primary/60", corner)}
              />
            ))}
          </div>

          <ul className="flex flex-col gap-2">
            {CHECKS.map((check) => (
              <li key={check.label} className="flex items-center gap-2 text-[11px]">
                <Check className="size-3 shrink-0 text-emerald-500" strokeWidth={2.5} aria-hidden />
                <span className="truncate text-muted-foreground">{check.label}</span>
              </li>
            ))}
          </ul>

          <div className="mt-auto border-t border-border/60 pt-3">
            <p className="flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
              <ShieldAlert className="size-3" aria-hidden />
              Flagged this session
            </p>
            <ul className="mt-2 flex flex-col gap-1.5">
              {EVENTS.map((event) => (
                <li key={event.label} className="flex items-center gap-2 text-[11px]">
                  <Circle
                    className={cn(
                      "size-1.5 shrink-0 fill-current",
                      event.tone === "alert" ? "text-destructive" : "text-amber-500",
                    )}
                    aria-hidden
                  />
                  <span className="truncate">{event.label}</span>
                  <span className="ml-auto shrink-0 font-mono tabular-nums text-muted-foreground">
                    {event.at}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </AppFrame>
  );
}

/** Small, honest annotations that float over the hero frame on wide screens. */
export function SessionAnnotations() {
  return (
    <>
      <div className="pointer-events-none absolute -top-3 -left-3 hidden items-center gap-2 rounded-xl border border-border/80 bg-background/95 px-3 py-2 shadow-overlay backdrop-blur lg:flex">
        <ScanFace className="size-4 text-primary" strokeWidth={1.75} aria-hidden />
        <span className="text-xs font-medium">Head pose calibrated per student</span>
      </div>
      <div className="pointer-events-none absolute -right-3 -bottom-3 hidden items-center gap-2 rounded-xl border border-border/80 bg-background/95 px-3 py-2 shadow-overlay backdrop-blur lg:flex">
        <ShieldAlert className="size-4 text-amber-500" strokeWidth={1.75} aria-hidden />
        <span className="text-xs font-medium">Every flag keeps an evidence frame</span>
      </div>
    </>
  );
}

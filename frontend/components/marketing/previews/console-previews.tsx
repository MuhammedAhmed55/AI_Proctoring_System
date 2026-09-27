import {
  CalendarClock,
  Check,
  FileBarChart,
  GraduationCap,
  Layers,
  ShieldAlert,
  Users,
} from "lucide-react";

import { AppFrame, Dot } from "@/components/marketing/primitives";
import { cn } from "@/lib/utils";

/**
 * The three console screens the landing page shows alongside the exam itself.
 *
 * Each one mirrors a route that exists: the teacher's test form, the teacher's
 * review of a flagged attempt, and the admin's academic structure. Field names,
 * statuses and violation labels are taken from those screens rather than
 * invented, so a visitor who signs up recognises what they were shown.
 */

/* ------------------------------------------------------------------ */
/* Teacher — schedule an assessment                                    */
/* ------------------------------------------------------------------ */

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <span
        className={cn(
          "truncate rounded-lg border border-border/70 bg-background px-2.5 py-1.5 text-xs",
          mono && "font-mono tabular-nums",
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function SchedulePreview({ className }: { className?: string }) {
  return (
    <AppFrame label="proctorai — teacher · new test" className={className}>
      <div className="p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Subject" value="CS310 · Database Systems" />
          <Field label="Section" value="BSCS-5A" />
        </div>
        <div className="mt-3">
          <Field label="Title" value="Quiz 2 — Normalisation" />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Field label="Date" value="12 Oct 2026" mono />
          <Field label="Start time" value="11:40" mono />
          <Field label="Duration" value="45 min" mono />
        </div>

        <div className="mt-5 rounded-lg border border-border/70">
          <div className="flex items-center justify-between border-b border-border/60 px-3 py-2">
            <span className="text-[11px] font-medium">Questions</span>
            <span className="font-mono text-[11px] text-muted-foreground">10 · 20 marks</span>
          </div>
          <ul className="divide-y divide-border/50">
            {[
              { n: "01", q: "Which normal form eliminates transitive dependencies?", m: "2" },
              { n: "02", q: "A relation in BCNF is always in…", m: "2" },
              { n: "03", q: "Which anomaly does normalisation prevent?", m: "2" },
            ].map((row) => (
              <li key={row.n} className="flex items-center gap-3 px-3 py-2">
                <span className="font-mono text-[11px] text-muted-foreground">{row.n}</span>
                <span className="min-w-0 flex-1 truncate text-xs">{row.q}</span>
                <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                  {row.m} marks
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <CalendarClock className="size-3" aria-hidden />
            Visible to the section once published
          </span>
          <span className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
            Publish
          </span>
        </div>
      </div>
    </AppFrame>
  );
}

/* ------------------------------------------------------------------ */
/* Teacher — review a flagged attempt                                  */
/* ------------------------------------------------------------------ */

const TIMELINE: { label: string; at: string; tone: "alert" | "warn" }[] = [
  { label: "Phone detected", at: "18:42", tone: "alert" },
  { label: "Looking away from the screen", at: "14:03", tone: "warn" },
  { label: "Tab switch", at: "11:07", tone: "warn" },
  { label: "Face not visible", at: "06:51", tone: "warn" },
];

export function ReviewPreview({ className }: { className?: string }) {
  return (
    <AppFrame label="proctorai — teacher · attempt review" className={className}>
      <div className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">Ahmed · Quiz 2</p>
            <p className="truncate text-xs text-muted-foreground">
              CS310 · submitted 12 Oct, 12:25
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
            Needs review
          </span>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_9rem]">
          <ul className="flex flex-col">
            {TIMELINE.map((event, i) => (
              <li key={event.label} className="flex items-start gap-3">
                {/* The rail: a dot per event, joined by a line that stops at
                    the last one rather than dangling past it. */}
                <div className="flex shrink-0 flex-col items-center self-stretch pt-1.5">
                  <Dot tone={event.tone} />
                  {i < TIMELINE.length - 1 && <span className="w-px flex-1 bg-border" />}
                </div>
                <div className="min-w-0 flex-1 pb-3">
                  <p className="truncate text-xs font-medium">{event.label}</p>
                  <p className="font-mono text-[10px] text-muted-foreground tabular-nums">
                    {event.at}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          {/* The evidence frame kept for the confirmed violation. */}
          <div className="flex flex-col gap-2">
            <div className="relative aspect-square overflow-hidden rounded-lg border border-destructive/30 bg-muted/60">
              <span className="absolute inset-x-0 top-0 bg-destructive/90 px-2 py-1 text-center font-mono text-[9px] tracking-wider text-white uppercase">
                Evidence · 18:42
              </span>
              <span
                aria-hidden
                className="absolute top-1/2 left-1/2 size-12 -translate-x-1/2 -translate-y-1/2 rounded-md border-2 border-destructive/70"
              />
            </div>
            <p className="text-[10px] leading-snug text-muted-foreground">
              One frame per confirmed violation — not a full recording.
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/60 pt-3">
          <span className="text-[11px] text-muted-foreground">Teacher decides the outcome</span>
          <span className="flex shrink-0 gap-2">
            <span className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium">
              Reject
            </span>
            <span className="rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground">
              Accept
            </span>
          </span>
        </div>
      </div>
    </AppFrame>
  );
}

/* ------------------------------------------------------------------ */
/* Admin — academic structure                                          */
/* ------------------------------------------------------------------ */

const TREE = [
  { icon: GraduationCap, label: "Computer Science", meta: "Department", depth: 0 },
  { icon: Layers, label: "BS Computer Science", meta: "Programme · 8 semesters", depth: 1 },
  { icon: Users, label: "Semester 5 · Section A", meta: "38 students", depth: 2 },
];

const SLOTS = [
  { subject: "CS310 · Database Systems", teacher: "Dr. Imran", assigned: true },
  { subject: "CS305 · Operating Systems", teacher: "Dr. Ayesha", assigned: true },
  { subject: "CS308 · Software Engineering", teacher: "Unassigned", assigned: false },
];

export function StructurePreview({ className }: { className?: string }) {
  return (
    <AppFrame label="proctorai — admin · academic" className={className}>
      <div className="p-4 sm:p-5">
        <ul className="flex flex-col gap-1.5">
          {TREE.map((node) => (
            <li
              key={node.label}
              className="flex items-center gap-2.5 rounded-lg border border-border/60 px-3 py-2"
              style={{ marginLeft: `${node.depth * 14}px` }}
            >
              <node.icon className="size-3.5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />
              <span className="min-w-0 flex-1 truncate text-xs font-medium">{node.label}</span>
              <span className="shrink-0 text-[10px] text-muted-foreground">{node.meta}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 rounded-lg border border-border/70">
          <div className="flex items-center justify-between border-b border-border/60 px-3 py-2">
            <span className="text-[11px] font-medium">Teaching slots</span>
            <span className="font-mono text-[11px] text-muted-foreground">one teacher each</span>
          </div>
          <ul className="divide-y divide-border/50">
            {SLOTS.map((slot) => (
              <li key={slot.subject} className="flex items-center gap-3 px-3 py-2">
                <span className="min-w-0 flex-1 truncate text-xs">{slot.subject}</span>
                <span
                  className={cn(
                    "flex shrink-0 items-center gap-1.5 text-[11px]",
                    slot.assigned ? "text-muted-foreground" : "text-amber-600 dark:text-amber-400",
                  )}
                >
                  {slot.assigned ? (
                    <Check className="size-3" strokeWidth={2.5} aria-hidden />
                  ) : (
                    <ShieldAlert className="size-3" aria-hidden />
                  )}
                  {slot.teacher}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <FileBarChart className="size-3" aria-hidden />
          Every change is written to the audit log
        </p>
      </div>
    </AppFrame>
  );
}

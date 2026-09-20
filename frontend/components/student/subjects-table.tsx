"use client";

import Link from "next/link";
import { BookOpen } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { subjectStatus, type StudentSubject } from "@/lib/types/student";
import { cn } from "@/lib/utils";

/**
 * The courses a student is registered for.
 *
 * Lifted out of app/student/subjects/page.tsx unchanged when that page gained
 * a second tab — the markup is the same, it just needed a name so the tab
 * switcher could put it beside the registration screen.
 *
 * Includes subjects with no teacher assigned yet, shown as "Not assigned":
 * they are real enrolments, and hiding them used to make a student's own
 * subject vanish (migration 030).
 */
export function SubjectsTable({ subjects }: { subjects: StudentSubject[] }) {
  return subjects.length === 0 ? (
      <EmptyState
        icon={BookOpen}
        title="No subjects yet"
        description="A subject appears here once an administrator has enrolled you in it and in a section it is taught to."
        variant="block"
      />
    ) : (
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <Th>Course</Th>
                <Th className="hidden md:table-cell">Teacher</Th>
                <Th className="hidden sm:table-cell">Section</Th>
                <Th className="text-right">Tests</Th>
                <Th className="hidden text-right lg:table-cell">Average</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {subjects.map((subject) => {
                const status = subjectStatus(subject);
                return (
                  <tr
                    key={`${subject.subject_id}-${subject.section_id}`}
                    className="border-b border-border transition-colors last:border-0 hover:bg-muted/40"
                  >
                    <td className="px-4 py-3">
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">{subject.subject_title}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          <span className="font-mono">{subject.subject_code}</span>
                          {subject.credit_hours !== null && ` · ${subject.credit_hours} cr`}
                          <span className="md:hidden"> · {subject.teacher_name}</span>
                        </span>
                      </div>
                    </td>
                    <td className="hidden px-4 py-3 whitespace-nowrap text-muted-foreground md:table-cell">
                      {subject.teacher_name}
                    </td>
                    <td className="hidden px-4 py-3 whitespace-nowrap text-muted-foreground sm:table-cell">
                      {subject.section_name}
                      <span className="ml-2 text-xs">
                        {subject.program_code} · Sem {subject.semester_number}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                      <span className="font-medium">{subject.completed_tests}</span>
                      <span className="text-muted-foreground">/{subject.total_tests}</span>
                    </td>
                    <td className="hidden px-4 py-3 text-right lg:table-cell">
                      {subject.average_percentage === null ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <span
                          className={cn(
                            "font-semibold tabular-nums",
                            subject.average_percentage < 50 && "text-destructive",
                            subject.average_percentage >= 80 &&
                              "text-emerald-700 dark:text-emerald-400",
                          )}
                        >
                          {subject.average_percentage}%
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {status.tone === "live" ? (
                        // Live is the only row that is actionable right now,
                        // so it is the only one that links out.
                        <Link
                          href="/student/tests"
                          className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-emerald-700 outline-none hover:bg-emerald-500/20 focus-visible:ring-3 focus-visible:ring-ring/50 dark:text-emerald-400"
                        >
                          <span className="relative flex size-1.5" aria-hidden>
                            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                            <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
                          </span>
                          {status.label}
                        </Link>
                      ) : (
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap",
                            status.tone === "upcoming"
                              ? "bg-sky-500/12 text-sky-700 dark:text-sky-400"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          {status.label}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
}

function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th
      scope="col"
      className={cn(
        "px-4 py-2.5 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase",
        className,
      )}
    >
      {children}
    </th>
  );
}

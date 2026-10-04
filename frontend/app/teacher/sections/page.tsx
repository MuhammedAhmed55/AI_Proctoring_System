import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Layers } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";
import { effectiveTestStatus } from "@/lib/types/teacher";

export const metadata: Metadata = { title: "My sections · Teacher" };

export default async function TeacherSectionsPage() {
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();

  const [assignments, tests] = await Promise.all([
    teacherService.listAssignments(supabase, profile.id),
    teacherService.listTests(supabase, profile.id),
  ]);

  const now = new Date();

  return (
    <>
      <PageHeader
        title="My sections"
        description="Class groups you teach. Membership comes from the enrolments an administrator configured — it cannot be edited here."
      />

      {assignments.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No sections assigned yet"
          description="An administrator assigns teachers to a subject and section together. Once that happens, your sections appear here."
          variant="block"
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <Th>Section</Th>
                  <Th>Subject</Th>
                  <Th className="hidden md:table-cell">Programme</Th>
                  <Th className="text-right">Students</Th>
                  <Th className="hidden text-right sm:table-cell">Live</Th>
                  <Th className="text-right">Upcoming</Th>
                  <Th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {assignments.map((a) => {
                  const scoped = tests.filter(
                    (t) => t.section_id === a.section_id && t.subject_id === a.subject_id,
                  );
                  const live = scoped.filter(
                    (t) => effectiveTestStatus(t, now) === "LIVE",
                  ).length;
                  const upcoming = scoped.filter(
                    (t) => effectiveTestStatus(t, now) === "SCHEDULED",
                  ).length;

                  return (
                    <tr
                      key={a.id}
                      className="border-b border-border transition-colors last:border-0 hover:bg-muted/40"
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/teacher/sections/${a.section_id}`}
                          className="relative rounded-md font-medium outline-none after:absolute after:inset-x-0 after:-inset-y-3 after:content-[''] hover:text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                          Section {a.section_name}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs text-muted-foreground">
                          {a.subject_code}
                        </span>
                        <span className="ml-2 text-muted-foreground">{a.subject_title}</span>
                      </td>
                      <td className="hidden px-4 py-3 whitespace-nowrap text-muted-foreground md:table-cell">
                        {a.program_code ?? "—"}
                        {a.semester_number !== null && ` · Sem ${a.semester_number}`}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">
                        {a.student_count}
                      </td>
                      <td className="hidden px-4 py-3 text-right tabular-nums sm:table-cell">
                        {live > 0 ? (
                          <span className="font-medium text-emerald-700 dark:text-emerald-400">
                            {live}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                        {upcoming}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/teacher/sections/${a.section_id}`}
                          aria-label={`Open section ${a.section_name}`}
                          className="inline-flex rounded-md p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                          <ChevronRight className="size-4" aria-hidden />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th
      scope="col"
      className={`px-4 py-2.5 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase ${className ?? ""}`}
    >
      {children}
    </th>
  );
}

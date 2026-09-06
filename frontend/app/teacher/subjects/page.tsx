import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";
import { effectiveTestStatus } from "@/lib/types/teacher";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "My subjects — ProctorAI Teacher" };

export default async function TeacherSubjectsPage() {
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();

  const [assignments, tests] = await Promise.all([
    teacherService.listAssignments(supabase, profile.id),
    teacherService.listTests(supabase, profile.id),
  ]);

  const now = new Date();

  // One row per subject, with the sections it is taught to folded in — a
  // teacher thinks in subjects, but the assignment grain is subject+section.
  const bySubject = new Map<
    string,
    {
      subjectId: string;
      code: string;
      title: string;
      sections: { id: string; name: string }[];
      students: Set<string>;
    }
  >();

  for (const a of assignments) {
    const entry = bySubject.get(a.subject_id) ?? {
      subjectId: a.subject_id,
      code: a.subject_code,
      title: a.subject_title,
      sections: [],
      students: new Set<string>(),
    };
    entry.sections.push({ id: a.section_id, name: a.section_name });
    for (const id of a.student_ids) entry.students.add(id);
    bySubject.set(a.subject_id, entry);
  }

  const subjects = [...bySubject.values()].sort((a, b) => a.code.localeCompare(b.code));

  const activeTestCount = (subjectId: string) =>
    tests.filter(
      (t) =>
        t.subject_id === subjectId &&
        ["SCHEDULED", "LIVE"].includes(effectiveTestStatus(t, now)),
    ).length;

  return (
    <>
      <PageHeader
        title="My subjects"
        description="Subjects an administrator has assigned to you. Assignments are managed centrally and cannot be changed from here."
      />

      {subjects.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No subjects assigned yet"
          description="An administrator assigns subjects and sections to teachers. Once that happens, they appear here."
          variant="block"
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {subjects.map((subject) => {
            const active = activeTestCount(subject.subjectId);
            return (
              <article
                key={subject.subjectId}
                className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <h2 className="truncate font-medium">{subject.title}</h2>
                    <span className="font-mono text-xs text-muted-foreground">
                      {subject.code}
                    </span>
                  </div>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <BookOpen className="size-4" strokeWidth={1.75} aria-hidden />
                  </span>
                </div>

                <dl className="grid grid-cols-3 gap-3 border-y border-border py-3">
                  <Stat label="Sections" value={subject.sections.length} />
                  <Stat label="Students" value={subject.students.size} />
                  <Stat label="Active tests" value={active} highlight={active > 0} />
                </dl>

                <div className="flex flex-wrap gap-1.5">
                  {subject.sections.map((section) => (
                    <Link
                      key={section.id}
                      href={`/teacher/sections/${section.id}`}
                      className="rounded-full border border-border px-2.5 py-1 text-xs transition-colors outline-none hover:border-primary/40 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      Section {section.name}
                    </Link>
                  ))}
                </div>

                <Link
                  href={`/teacher/tests?subject=${subject.subjectId}`}
                  className="rounded-md text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  View tests
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

function Stat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: number;
  highlight?: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "text-lg font-semibold tabular-nums",
          highlight && "text-primary",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

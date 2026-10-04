import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Users } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Section } from "@/components/shared/section";
import { IdentityCell } from "@/components/shared/user-avatar";
import { StatusPill } from "@/components/admin/status-pill";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/services/session.service";
import { teacherService } from "@/lib/services/teacher.service";
import type { AccountStatus } from "@/lib/types/auth";
import { formatDateTime } from "@/lib/utils";

/**
 * The teacher's assignments for this section, read once per request.
 *
 * Authorization, not presentation: a section this teacher was never assigned
 * is not theirs to look at, whatever id lands in the URL. RLS would also stop
 * the roster read, but answering "not found" here avoids leaking that the
 * section exists at all. generateMetadata shares the result through cache(),
 * so the check is not paid for twice.
 */
const loadSection = cache(async (id: string) => {
  const profile = await requireRole("TEACHER");
  const supabase = await createClient();
  const assignments = await teacherService.listAssignments(supabase, profile.id);
  return assignments.filter((a) => a.section_id === id);
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const mine = await loadSection(id);
  if (mine.length === 0) return { title: "Section not found · Teacher" };
  return { title: `Section ${mine[0].section_name} · Teacher` };
}

export default async function TeacherSectionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const mine = await loadSection(id);
  if (mine.length === 0) notFound();

  const roster = await teacherService.listSectionRoster(supabase, id);
  const section = mine[0];

  return (
    <>
      <Link
        href="/teacher/sections"
        className="inline-flex w-fit items-center gap-2 rounded-md text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to sections
      </Link>

      <PageHeader
        title={`Section ${section.section_name}`}
        description={[
          section.program_code,
          section.semester_number !== null ? `Semester ${section.semester_number}` : null,
          section.session_name,
        ]
          .filter(Boolean)
          .join(" · ")}
      />

      <Section
        title="Subjects you teach here"
        description="Each pairing was assigned by an administrator"
      >
        <ul className="flex flex-wrap gap-2">
          {mine.map((a) => (
            <li
              key={a.id}
              className="rounded-full border border-border px-3 py-1.5 text-sm"
            >
              <span className="font-mono text-xs text-muted-foreground">{a.subject_code}</span>
              <span className="ml-2">{a.subject_title}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title="Students"
        description={`${roster.length} enrolled in this section`}
      >
        {roster.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No students enrolled yet"
            description="Enrolment is managed by an administrator under Assignments. Students appear here once they are placed in this section."
            variant="block"
          />
        ) : (
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40">
                    <th
                      scope="col"
                      className="px-4 py-2.5 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase"
                    >
                      Student
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-2.5 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase"
                    >
                      Status
                    </th>
                    <th
                      scope="col"
                      className="hidden px-4 py-2.5 text-right text-xs font-medium tracking-wide text-muted-foreground uppercase sm:table-cell"
                    >
                      Enrolled
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {roster.map((student) => (
                    <tr key={student.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3">
                        <IdentityCell
                          name={student.full_name}
                          email={student.email}
                          seed={student.id}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill status={student.status as AccountStatus} />
                      </td>
                      <td className="hidden px-4 py-3 text-right whitespace-nowrap text-muted-foreground sm:table-cell">
                        {formatDateTime(student.enrolled_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Section>
    </>
  );
}

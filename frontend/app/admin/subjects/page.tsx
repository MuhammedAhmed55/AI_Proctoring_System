import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { CurriculumManager } from "@/components/admin/curriculum-manager";
import { createClient } from "@/lib/supabase/server";
import { adminService } from "@/lib/services/admin.service";
import type {
  Department,
  Program,
  ProgramCurriculumRow,
  Section,
  Semester,
  Subject,
} from "@/lib/types/admin";

export const metadata: Metadata = { title: "Subjects — ProctorAI Admin" };

export default async function SubjectsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supabase = await createClient();

  // Deep-linked from the teaching grid and the enrolment roster, both of which
  // can tell an admin exactly which programme-semester has no curriculum. Sent
  // as query params so the link is a plain href rather than client state.
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const initialTab = one(params.tab) === "curriculum" ? ("curriculum" as const) : undefined;
  const initialProgramId = one(params.program);
  const rawSemester = Number(one(params.semester));
  const initialSemesterNumber =
    Number.isInteger(rawSemester) && rawSemester >= 1 && rawSemester <= 12
      ? rawSemester
      : undefined;
  // semesters + sections are read only so the editor can say how many real
  // sections a curriculum change reaches. The curriculum is keyed on a
  // semester NUMBER, so one edit touches every session that has got that far —
  // stating the count is what turns a silent edit into an informed one.
  const [subjects, departments, programs, curriculum, semesters, sections] =
    await Promise.all([
    adminService.listResource(supabase, "subjects"),
    adminService.listResource(supabase, "departments"),
    adminService.listResource(supabase, "programs"),
    adminService.listResource(supabase, "program_curriculum"),
    adminService.listResource(supabase, "semesters"),
    adminService.listResource(supabase, "sections"),
    ]);

  return (
    <>
      <PageHeader
        title="Subjects"
        description="Courses each department offers, and which semester of each programme studies them."
      />

      <CurriculumManager
        subjects={subjects as Subject[]}
        departments={departments as Department[]}
        programs={programs as Program[]}
        curriculum={curriculum as ProgramCurriculumRow[]}
        semesters={semesters as Semester[]}
        sections={sections as Section[]}
        initialTab={initialTab}
        initialProgramId={initialProgramId}
        initialSemesterNumber={initialSemesterNumber}
      />
    </>
  );
}

"use client";

import { useState } from "react";

import { CurriculumEditor } from "@/components/admin/curriculum-editor";
import { SegmentedTabPanel, SegmentedTabs } from "@/components/shared/segmented-tabs";
import { SubjectsManager } from "@/components/admin/subjects-manager";
import type {
  Department,
  Program,
  ProgramCurriculumRow,
  Section,
  Semester,
  Subject,
} from "@/lib/types/admin";

/**
 * Subjects, and which semester of which programme studies them.
 *
 * The second tab is the piece that removes most of the admin workload. Before
 * it, "which subjects does this student take" was a fact typed in per student:
 * a 40-person section across 6 subjects meant 240 rows entered by hand, every
 * term, with a silent failure mode — a student missing one row simply never
 * saw that subject's exams.
 *
 * Entering it once per programme and semester instead means placement derives
 * the enrolments (migration 027). Forty students becomes one row.
 */
export function CurriculumManager({
  subjects,
  departments,
  programs,
  curriculum,
  semesters,
  sections,
  initialTab,
  initialProgramId,
  initialSemesterNumber,
}: {
  subjects: Subject[];
  departments: Department[];
  programs: Program[];
  curriculum: ProgramCurriculumRow[];
  semesters: Semester[];
  sections: Section[];
  /** Set when something deep-linked here to fix a specific curriculum gap. */
  initialTab?: "subjects" | "curriculum";
  initialProgramId?: string;
  initialSemesterNumber?: number;
}) {
  const [tab, setTab] = useState<"subjects" | "curriculum">(initialTab ?? "subjects");

  const tabs = [
    { id: "subjects" as const, label: "Subjects", count: subjects.length },
    { id: "curriculum" as const, label: "Curriculum", count: curriculum.length },
  ];

  return (
    <div className="flex flex-col gap-5">
      <SegmentedTabs tabs={tabs} value={tab} onChange={setTab} aria-label="Subjects and curriculum" />

      {tab === "subjects" && (
        <SegmentedTabPanel id="subjects">
          <SubjectsManager subjects={subjects} departments={departments} />
        </SegmentedTabPanel>
      )}

      {tab === "curriculum" && (
        <SegmentedTabPanel id="curriculum">
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground text-pretty">
              What each programme teaches in each semester. Students placed in a section are
              enrolled in every subject listed for their semester, automatically.
            </p>

            <CurriculumEditor
              subjects={subjects}
              programs={programs}
              curriculum={curriculum}
              semesters={semesters}
              sections={sections}
              initialProgramId={initialProgramId}
              initialSemesterNumber={initialSemesterNumber}
            />
          </div>
        </SegmentedTabPanel>
      )}
    </div>
  );
}

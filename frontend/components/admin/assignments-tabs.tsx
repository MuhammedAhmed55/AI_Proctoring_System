"use client";

import { useState } from "react";
import { Layers } from "lucide-react";

import { EnrollmentRoster } from "@/components/admin/enrollment-roster";
import { TeachingGrid } from "@/components/admin/teaching-grid";
import { ResourceManager } from "@/components/admin/resource-manager";
import { SegmentedTabPanel, SegmentedTabs } from "@/components/shared/segmented-tabs";
import type {
  AcademicSession,
  EnrollmentHealth,
  EnrollmentRosterRow,
  Program,
  Section,
  SectionEnrollment,
  Semester,
  SubjectEnrollment,
  TeacherAssignment,
} from "@/lib/types/admin";
import type { Profile } from "@/lib/types/auth";

interface Props {
  teacherAssignments: TeacherAssignment[];
  sectionEnrollments: SectionEnrollment[];
  subjectEnrollments: SubjectEnrollment[];
  roster: EnrollmentRosterRow[];
  health: EnrollmentHealth;
  sections: Section[];
  semesters: Semester[];
  programs: Program[];
  sessions: AcademicSession[];
  teachers: Profile[];
  students: Profile[];
  /** Which tab to open on, so the dashboard can link straight to the roster. */
  defaultTab?: "teaching" | "sections" | "subjects";
}

export function AssignmentsTabs({
  teacherAssignments,
  sectionEnrollments,
  subjectEnrollments,
  roster,
  health,
  sections,
  semesters,
  programs,
  sessions,
  teachers,
  students,
  defaultTab = "teaching",
}: Props) {
  const TABS = [
    { id: "teaching", label: "Teaching", count: teacherAssignments.length },
    { id: "sections", label: "Section enrollment", count: sectionEnrollments.length },
    { id: "subjects", label: "Enrollment roster", count: subjectEnrollments.length },
  ] as const;

  type TabId = (typeof TABS)[number]["id"];
  const [tab, setTab] = useState<TabId>(defaultTab);

  const personLabel = (list: Profile[], id: string) => {
    const p = list.find((u) => u.id === id);
    return p ? (p.full_name ?? p.email) : "—";
  };
  const sectionLabel = (id: string) => {
    const sec = sections.find((x) => x.id === id);
    if (!sec) return "—";
    const sem = semesters.find((s) => s.id === sec.semester_id);
    const prog = programs.find((p) => p.id === sem?.program_id);
    const sess = sessions.find((s) => s.id === sem?.academic_session_id);
    return `${prog?.code ?? "—"} · ${sess?.name ?? "—"} · Sem ${sem?.number ?? "—"} · ${sec.name}`;
  };

  const studentOptions = students.map((s) => ({ value: s.id, label: s.full_name ?? s.email }));
  const sectionOptions = sections.map((s) => ({ value: s.id, label: sectionLabel(s.id) }));

  return (
    <div className="flex flex-col gap-5">
      <SegmentedTabs tabs={TABS} value={tab} onChange={setTab} aria-label="Assignment types" />

      {tab === "teaching" && (
        <SegmentedTabPanel id="teaching">
          <TeachingGrid
            programs={programs}
            sessions={sessions}
            semesters={semesters}
            sections={sections}
            teachers={teachers}
          />
        </SegmentedTabPanel>
      )}

      {tab === "sections" && (
        <SegmentedTabPanel id="sections">
          <ResourceManager
            slug="section-enrollments"
            singular="Placement"
            editable={false}
            // Creating goes through admin_place_student(), which also enrols
            // the student in the section's core subjects. A plain insert here
            // used to leave them in a section studying nothing — and because
            // eligibility needs both, they silently saw no exams.
            createUrl="/api/admin/placements"
            toCreatePayload={(values) => ({
              studentId: values.student_id,
              sectionId: values.section_id,
            })}
            rows={sectionEnrollments}
            emptyIcon={Layers}
            describeRow={(r) =>
              `${personLabel(students, r.student_id)} — ${sectionLabel(r.section_id)}`
            }
            columns={[
              {
                key: "student",
                header: "Student",
                cell: (r) => (
                  <span className="font-medium">{personLabel(students, r.student_id)}</span>
                ),
              },
              {
                key: "section",
                header: "Section",
                cell: (r) => <Muted>{sectionLabel(r.section_id)}</Muted>,
              },
            ]}
            fields={[
              {
                name: "student_id",
                label: "Student",
                type: "select",
                required: true,
                options: studentOptions,
                emptyHint: "Approve a student account first.",
              },
              {
                name: "section_id",
                label: "Section",
                type: "select",
                required: true,
                options: sectionOptions,
                emptyHint: "Create a section first.",
              },
            ]}
            emptyTitle="No placements yet"
            emptyDescription="Place an approved student into a section — their core subjects follow automatically."
          />
        </SegmentedTabPanel>
      )}

      {tab === "subjects" && (
        <SegmentedTabPanel id="subjects">
          <EnrollmentRoster rows={roster} health={health} />
        </SegmentedTabPanel>
      )}

    </div>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-sm text-muted-foreground">{children}</span>;
}

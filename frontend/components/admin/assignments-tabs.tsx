"use client";

import { useState } from "react";
import { BookOpen, ClipboardList, Layers } from "lucide-react";

import { ResourceManager } from "@/components/admin/resource-manager";
import { SegmentedTabPanel, SegmentedTabs } from "@/components/shared/segmented-tabs";
import type {
  AcademicSession,
  Program,
  Section,
  SectionEnrollment,
  Semester,
  Subject,
  SubjectEnrollment,
  TeacherAssignment,
} from "@/lib/types/admin";
import type { Profile } from "@/lib/types/auth";

interface Props {
  teacherAssignments: TeacherAssignment[];
  sectionEnrollments: SectionEnrollment[];
  subjectEnrollments: SubjectEnrollment[];
  subjects: Subject[];
  sections: Section[];
  semesters: Semester[];
  programs: Program[];
  sessions: AcademicSession[];
  teachers: Profile[];
  students: Profile[];
}

export function AssignmentsTabs({
  teacherAssignments,
  sectionEnrollments,
  subjectEnrollments,
  subjects,
  sections,
  semesters,
  programs,
  sessions,
  teachers,
  students,
}: Props) {
  const TABS = [
    { id: "teaching", label: "Teaching", count: teacherAssignments.length },
    { id: "sections", label: "Section enrollment", count: sectionEnrollments.length },
    { id: "subjects", label: "Subject enrollment", count: subjectEnrollments.length },
  ] as const;

  type TabId = (typeof TABS)[number]["id"];
  const [tab, setTab] = useState<TabId>("teaching");

  const personLabel = (list: Profile[], id: string) => {
    const p = list.find((u) => u.id === id);
    return p ? (p.full_name ?? p.email) : "—";
  };
  const subjectLabel = (id: string) => {
    const s = subjects.find((x) => x.id === id);
    return s ? `${s.title} (${s.code})` : "—";
  };
  const sectionLabel = (id: string) => {
    const sec = sections.find((x) => x.id === id);
    if (!sec) return "—";
    const sem = semesters.find((s) => s.id === sec.semester_id);
    const prog = programs.find((p) => p.id === sem?.program_id);
    const sess = sessions.find((s) => s.id === sem?.academic_session_id);
    return `${prog?.code ?? "—"} · ${sess?.name ?? "—"} · Sem ${sem?.number ?? "—"} · ${sec.name}`;
  };

  const teacherOptions = teachers.map((t) => ({ value: t.id, label: t.full_name ?? t.email }));
  const studentOptions = students.map((s) => ({ value: s.id, label: s.full_name ?? s.email }));
  const subjectOptions = subjects.map((s) => ({ value: s.id, label: `${s.title} (${s.code})` }));
  const sectionOptions = sections.map((s) => ({ value: s.id, label: sectionLabel(s.id) }));

  return (
    <div className="flex flex-col gap-5">
      <SegmentedTabs tabs={TABS} value={tab} onChange={setTab} aria-label="Assignment types" />

      {tab === "teaching" && (
        <SegmentedTabPanel id="teaching">
          <ResourceManager
            slug="teacher-assignments"
            singular="Assignment"
            editable={false}
            rows={teacherAssignments}
            emptyIcon={ClipboardList}
            describeRow={(r) =>
              `${personLabel(teachers, r.teacher_id)} — ${subjectLabel(r.subject_id)}`
            }
            columns={[
              {
                key: "teacher",
                header: "Teacher",
                cell: (r) => (
                  <span className="font-medium">{personLabel(teachers, r.teacher_id)}</span>
                ),
              },
              {
                key: "subject",
                header: "Subject",
                cell: (r) => <Muted>{subjectLabel(r.subject_id)}</Muted>,
              },
              {
                key: "section",
                header: "Section",
                hideOnMobile: true,
                cell: (r) => <Muted>{sectionLabel(r.section_id)}</Muted>,
              },
            ]}
            fields={[
              {
                name: "teacher_id",
                label: "Teacher",
                type: "select",
                required: true,
                options: teacherOptions,
                emptyHint: "Approve a teacher account first.",
              },
              {
                name: "subject_id",
                label: "Subject",
                type: "select",
                required: true,
                options: subjectOptions,
                emptyHint: "Create a subject first.",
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
            emptyTitle="No teaching assignments yet"
            emptyDescription="Assign a teacher to a subject and section to get started."
          />
        </SegmentedTabPanel>
      )}

      {tab === "sections" && (
        <SegmentedTabPanel id="sections">
          <ResourceManager
            slug="section-enrollments"
            singular="Enrollment"
            editable={false}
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
            emptyTitle="No section enrollments yet"
            emptyDescription="Place an approved student into a class section."
          />
        </SegmentedTabPanel>
      )}

      {tab === "subjects" && (
        <SegmentedTabPanel id="subjects">
          <ResourceManager
            slug="subject-enrollments"
            singular="Enrollment"
            editable={false}
            rows={subjectEnrollments}
            emptyIcon={BookOpen}
            describeRow={(r) =>
              `${personLabel(students, r.student_id)} — ${subjectLabel(r.subject_id)}`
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
                key: "subject",
                header: "Subject",
                cell: (r) => <Muted>{subjectLabel(r.subject_id)}</Muted>,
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
                name: "subject_id",
                label: "Subject",
                type: "select",
                required: true,
                options: subjectOptions,
                emptyHint: "Create a subject first.",
              },
            ]}
            emptyTitle="No subject enrollments yet"
            emptyDescription="Enroll an approved student into a subject."
          />
        </SegmentedTabPanel>
      )}
    </div>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-sm text-muted-foreground">{children}</span>;
}

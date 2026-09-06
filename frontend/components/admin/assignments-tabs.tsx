"use client";

import { useState } from "react";

import { ResourceManager } from "@/components/admin/resource-manager";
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
import { cn } from "@/lib/utils";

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

const TABS = [
  { id: "teaching", label: "Teacher → Subject & Section" },
  { id: "sections", label: "Student → Section" },
  { id: "subjects", label: "Student → Subject" },
] as const;

type TabId = (typeof TABS)[number]["id"];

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

  const teacherOptions = teachers.map((t) => ({
    value: t.id,
    label: t.full_name ?? t.email,
  }));
  const studentOptions = students.map((s) => ({
    value: s.id,
    label: s.full_name ?? s.email,
  }));
  const subjectOptions = subjects.map((s) => ({ value: s.id, label: `${s.title} (${s.code})` }));
  const sectionOptions = sections.map((s) => ({ value: s.id, label: sectionLabel(s.id) }));

  return (
    <div className="flex flex-col gap-5">
      <div className="-mx-1 overflow-x-auto px-1">
        <div className="flex min-w-max gap-1 rounded-full border border-border p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? "true" : undefined}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-sm whitespace-nowrap transition-colors",
                tab === t.id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "teaching" && (
        <ResourceManager
          slug="teacher-assignments"
          singular="Assignment"
          editable={false}
          rows={teacherAssignments}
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
              cell: (r) => <Muted>{sectionLabel(r.section_id)}</Muted>,
            },
          ]}
          fields={[
            { name: "teacher_id", label: "Teacher", type: "select", required: true, options: teacherOptions },
            { name: "subject_id", label: "Subject", type: "select", required: true, options: subjectOptions },
            { name: "section_id", label: "Section", type: "select", required: true, options: sectionOptions },
          ]}
          emptyTitle="No teaching assignments yet"
          emptyDescription="Assign a teacher to a subject for a specific section. Both are set together."
        />
      )}

      {tab === "sections" && (
        <ResourceManager
          slug="section-enrollments"
          singular="Enrollment"
          editable={false}
          rows={sectionEnrollments}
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
            { name: "student_id", label: "Student", type: "select", required: true, options: studentOptions },
            { name: "section_id", label: "Section", type: "select", required: true, options: sectionOptions },
          ]}
          emptyTitle="No students enrolled in sections yet"
          emptyDescription="Place an approved student into a class section."
        />
      )}

      {tab === "subjects" && (
        <ResourceManager
          slug="subject-enrollments"
          singular="Enrollment"
          editable={false}
          rows={subjectEnrollments}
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
            { name: "student_id", label: "Student", type: "select", required: true, options: studentOptions },
            { name: "subject_id", label: "Subject", type: "select", required: true, options: subjectOptions },
          ]}
          emptyTitle="No subject enrollments yet"
          emptyDescription="Enroll an approved student into a subject."
        />
      )}
    </div>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-sm text-muted-foreground">{children}</span>;
}

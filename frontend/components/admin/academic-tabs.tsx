"use client";

import { useState } from "react";

import { ResourceManager } from "@/components/admin/resource-manager";
import type {
  AcademicSession,
  Department,
  Program,
  Section,
  Semester,
} from "@/lib/types/admin";
import { cn } from "@/lib/utils";

interface Props {
  departments: Department[];
  programs: Program[];
  sessions: AcademicSession[];
  semesters: Semester[];
  sections: Section[];
}

const TABS = [
  { id: "departments", label: "Departments" },
  { id: "programs", label: "Programs" },
  { id: "sessions", label: "Sessions" },
  { id: "semesters", label: "Semesters" },
  { id: "sections", label: "Sections" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function AcademicTabs({ departments, programs, sessions, semesters, sections }: Props) {
  const [tab, setTab] = useState<TabId>("departments");

  const deptOptions = departments.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` }));
  const programOptions = programs.map((p) => ({ value: p.id, label: `${p.name} (${p.code})` }));
  const sessionOptions = sessions.map((s) => ({ value: s.id, label: s.name }));
  const semesterOptions = semesters.map((s) => ({
    value: s.id,
    label: semesterLabel(s, programs, sessions),
  }));

  const deptName = (id: string) => departments.find((d) => d.id === id)?.name ?? "—";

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

      {tab === "departments" && (
        <ResourceManager
          slug="departments"
          singular="Department"
          rows={departments}
          columns={[
            { key: "name", header: "Name", cell: (r) => <span className="font-medium">{r.name}</span> },
            { key: "code", header: "Code", cell: (r) => <Mono>{r.code}</Mono> },
          ]}
          fields={[
            { name: "name", label: "Name", required: true, placeholder: "Computer Science" },
            { name: "code", label: "Code", required: true, placeholder: "CS" },
          ]}
          emptyDescription="Departments are the top of the academic hierarchy. Add one to begin."
        />
      )}

      {tab === "programs" && (
        <ResourceManager
          slug="programs"
          singular="Program"
          rows={programs}
          columns={[
            { key: "name", header: "Name", cell: (r) => <span className="font-medium">{r.name}</span> },
            { key: "code", header: "Code", cell: (r) => <Mono>{r.code}</Mono> },
            {
              key: "department",
              header: "Department",
              cell: (r) => <Muted>{deptName(r.department_id)}</Muted>,
            },
          ]}
          fields={[
            { name: "name", label: "Name", required: true, placeholder: "BS Computer Science" },
            { name: "code", label: "Code", required: true, placeholder: "BSCS" },
            {
              name: "department_id",
              label: "Department",
              type: "select",
              required: true,
              options: deptOptions,
            },
          ]}
          emptyDescription="Programs belong to a department. Create a department first if the list is empty."
        />
      )}

      {tab === "sessions" && (
        <ResourceManager
          slug="academic-sessions"
          singular="Session"
          rows={sessions}
          columns={[
            { key: "name", header: "Name", cell: (r) => <span className="font-medium">{r.name}</span> },
            {
              key: "range",
              header: "Dates",
              cell: (r) => (
                <Muted>
                  {r.starts_on || r.ends_on
                    ? `${r.starts_on ?? "—"} → ${r.ends_on ?? "—"}`
                    : "Not set"}
                </Muted>
              ),
            },
            {
              key: "current",
              header: "Current",
              skeleton: "pill",
              cell: (r) =>
                r.is_current ? (
                  <span className="inline-flex items-center rounded-full bg-emerald-500/12 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    Current
                  </span>
                ) : (
                  <Muted>—</Muted>
                ),
            },
          ]}
          fields={[
            { name: "name", label: "Name", required: true, placeholder: "2025–2026" },
            { name: "starts_on", label: "Starts on", type: "date" },
            { name: "ends_on", label: "Ends on", type: "date" },
            {
              name: "is_current",
              label: "Current session",
              type: "checkbox",
              placeholder: "Mark as the active session",
            },
          ]}
          emptyDescription="An academic session is a year or term, e.g. 2025–2026."
        />
      )}

      {tab === "semesters" && (
        <ResourceManager
          slug="semesters"
          singular="Semester"
          rows={semesters}
          columns={[
            {
              key: "label",
              header: "Semester",
              cell: (r) => (
                <span className="font-medium">{semesterLabel(r, programs, sessions)}</span>
              ),
            },
            { key: "number", header: "Number", cell: (r) => <Muted>{r.number}</Muted> },
          ]}
          fields={[
            {
              name: "program_id",
              label: "Program",
              type: "select",
              required: true,
              options: programOptions,
            },
            {
              name: "academic_session_id",
              label: "Academic session",
              type: "select",
              required: true,
              options: sessionOptions,
            },
            { name: "number", label: "Semester number", type: "number", required: true, placeholder: "1" },
          ]}
          emptyDescription="A semester pairs a program with an academic session, numbered 1–12."
        />
      )}

      {tab === "sections" && (
        <ResourceManager
          slug="sections"
          singular="Section"
          rows={sections}
          columns={[
            { key: "name", header: "Name", cell: (r) => <span className="font-medium">{r.name}</span> },
            {
              key: "semester",
              header: "Semester",
              cell: (r) => (
                <Muted>
                  {semesterLabel(
                    semesters.find((s) => s.id === r.semester_id),
                    programs,
                    sessions,
                  )}
                </Muted>
              ),
            },
            {
              key: "capacity",
              header: "Capacity",
              cell: (r) => <Muted>{r.capacity ?? "—"}</Muted>,
            },
          ]}
          fields={[
            {
              name: "semester_id",
              label: "Semester",
              type: "select",
              required: true,
              options: semesterOptions,
            },
            { name: "name", label: "Section name", required: true, placeholder: "A" },
            { name: "capacity", label: "Capacity", type: "number", placeholder: "40" },
          ]}
          emptyDescription="Sections divide a semester into class groups students are enrolled into."
        />
      )}
    </div>
  );
}

function semesterLabel(
  semester: Semester | undefined,
  programs: Program[],
  sessions: AcademicSession[],
) {
  if (!semester) return "—";
  const program = programs.find((p) => p.id === semester.program_id);
  const session = sessions.find((s) => s.id === semester.academic_session_id);
  return `${program?.code ?? "—"} · ${session?.name ?? "—"} · Sem ${semester.number}`;
}

function Mono({ children }: { children: React.ReactNode }) {
  return <span className="font-mono text-xs text-muted-foreground">{children}</span>;
}

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-sm text-muted-foreground">{children}</span>;
}

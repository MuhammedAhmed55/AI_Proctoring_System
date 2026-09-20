"use client";

import { useState } from "react";
import { Building2, CalendarRange, GraduationCap, Layers, Network } from "lucide-react";

import { ResourceManager } from "@/components/admin/resource-manager";
import { SegmentedTabPanel, SegmentedTabs } from "@/components/shared/segmented-tabs";
import type {
  AcademicSession,
  Department,
  Program,
  Section,
  Semester,
} from "@/lib/types/admin";

interface Props {
  departments: Department[];
  programs: Program[];
  sessions: AcademicSession[];
  semesters: Semester[];
  sections: Section[];
}

export function AcademicTabs({
  departments,
  programs,
  sessions,
  semesters,
  sections,
}: Props) {
  const TABS = [
    { id: "departments", label: "Departments", count: departments.length },
    { id: "programs", label: "Programs", count: programs.length },
    { id: "sessions", label: "Sessions", count: sessions.length },
    { id: "semesters", label: "Semesters", count: semesters.length },
    { id: "sections", label: "Sections", count: sections.length },
  ] as const;

  type TabId = (typeof TABS)[number]["id"];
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
      <SegmentedTabs
        tabs={TABS}
        value={tab}
        onChange={setTab}
        aria-label="Academic structure sections"
      />

      {tab === "departments" && (
        <SegmentedTabPanel id="departments">
          <ResourceManager
            slug="departments"
            singular="Department"
            rows={departments}
            describeRow={(r) => `${r.name} (${r.code})`}
            emptyIcon={Building2}
            columns={[
              {
                key: "name",
                header: "Name",
                cell: (r) => <span className="font-medium">{r.name}</span>,
              },
              { key: "code", header: "Code", cell: (r) => <Mono>{r.code}</Mono> },
            ]}
            fields={[
              { name: "name", label: "Name", required: true, placeholder: "Computer Science" },
              { name: "code", label: "Code", required: true, placeholder: "CS" },
            ]}
            emptyTitle="No departments yet"
            emptyDescription="Departments are the top of the academic hierarchy. Add one to begin."
          />
        </SegmentedTabPanel>
      )}

      {tab === "programs" && (
        <SegmentedTabPanel id="programs">
          <ResourceManager
            slug="programs"
            singular="Program"
            rows={programs}
            describeRow={(r) => `${r.name} (${r.code})`}
            emptyIcon={GraduationCap}
            columns={[
              {
                key: "name",
                header: "Name",
                cell: (r) => <span className="font-medium">{r.name}</span>,
              },
              { key: "code", header: "Code", cell: (r) => <Mono>{r.code}</Mono> },
              {
                key: "department",
                header: "Department",
                hideOnMobile: true,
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
                emptyHint: "Create a department first.",
              },
            ]}
            emptyTitle="No programs yet"
            emptyDescription="Programs belong to a department. Create a department first if the list is empty."
          />
        </SegmentedTabPanel>
      )}

      {tab === "sessions" && (
        <SegmentedTabPanel id="sessions">
          <ResourceManager
            slug="academic-sessions"
            singular="Session"
            rows={sessions}
            describeRow={(r) => r.name}
            emptyIcon={CalendarRange}
            columns={[
              {
                key: "name",
                header: "Name",
                cell: (r) => <span className="font-medium">{r.name}</span>,
              },
              {
                key: "range",
                header: "Dates",
                hideOnMobile: true,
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
            emptyTitle="No academic sessions yet"
            emptyDescription="An academic session is a year or term, e.g. 2025–2026."
          />
        </SegmentedTabPanel>
      )}

      {tab === "semesters" && (
        <SegmentedTabPanel id="semesters">
          <ResourceManager
            slug="semesters"
            singular="Semester"
            rows={semesters}
            describeRow={(r) => semesterLabel(r, programs, sessions)}
            emptyIcon={Network}
            columns={[
              {
                key: "label",
                header: "Semester",
                cell: (r) => (
                  <span className="font-medium">{semesterLabel(r, programs, sessions)}</span>
                ),
              },
              {
                key: "number",
                header: "Number",
                hideOnMobile: true,
                cell: (r) => <Muted>{r.number}</Muted>,
              },
            ]}
            fields={[
              {
                name: "program_id",
                label: "Program",
                type: "select",
                required: true,
                options: programOptions,
                emptyHint: "Create a program first.",
              },
              {
                name: "academic_session_id",
                label: "Academic session",
                type: "select",
                required: true,
                options: sessionOptions,
                emptyHint: "Create an academic session first.",
              },
              {
                name: "number",
                label: "Semester number",
                type: "number",
                required: true,
                placeholder: "1",
              },
            ]}
            emptyTitle="No semesters yet"
            emptyDescription="A semester pairs a program with an academic session, numbered 1–12."
          />
        </SegmentedTabPanel>
      )}

      {tab === "sections" && (
        <SegmentedTabPanel id="sections">
          <ResourceManager
            slug="sections"
            singular="Section"
            rows={sections}
            describeRow={(r) => r.name}
            emptyIcon={Layers}
            columns={[
              {
                key: "name",
                header: "Name",
                cell: (r) => <span className="font-medium">{r.name}</span>,
              },
              {
                key: "semester",
                header: "Semester",
                hideOnMobile: true,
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
                emptyHint: "Create a semester first.",
              },
              { name: "name", label: "Section name", required: true, placeholder: "A" },
              { name: "capacity", label: "Capacity", type: "number", placeholder: "40" },
            ]}
            emptyTitle="No sections yet"
            emptyDescription="Sections divide a semester into class groups students are enrolled into."
          />
        </SegmentedTabPanel>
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

"use client";

import { BookOpen } from "lucide-react";

import { ResourceManager } from "@/components/admin/resource-manager";
import type { Department, Subject } from "@/lib/types/admin";

export function SubjectsManager({
  subjects,
  departments,
}: {
  subjects: Subject[];
  departments: Department[];
}) {
  const deptName = (id: string) => departments.find((d) => d.id === id)?.name ?? "—";

  return (
    <ResourceManager
      slug="subjects"
      singular="Subject"
      rows={subjects}
      emptyIcon={BookOpen}
      describeRow={(r) => `${r.title} (${r.code})`}
      columns={[
        {
          key: "title",
          header: "Subject",
          cell: (r) => <span className="font-medium">{r.title}</span>,
        },
        {
          key: "code",
          header: "Code",
          cell: (r) => <span className="font-mono text-xs text-muted-foreground">{r.code}</span>,
        },
        {
          key: "department",
          header: "Department",
          hideOnMobile: true,
          cell: (r) => (
            <span className="text-sm text-muted-foreground">{deptName(r.department_id)}</span>
          ),
        },
        {
          key: "credits",
          header: "Credit hours",
          hideOnMobile: true,
          cell: (r) => (
            <span className="text-sm text-muted-foreground">{r.credit_hours ?? "—"}</span>
          ),
        },
      ]}
      fields={[
        { name: "title", label: "Title", required: true, placeholder: "Data Structures" },
        { name: "code", label: "Code", required: true, placeholder: "CS201" },
        {
          name: "department_id",
          label: "Department",
          type: "select",
          required: true,
          options: departments.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` })),
          emptyHint: "Create a department first.",
        },
        { name: "credit_hours", label: "Credit hours", type: "number", placeholder: "3" },
      ]}
      emptyTitle="No subjects yet"
      emptyDescription="Subjects belong to a department. Create a department first if the list is empty."
    />
  );
}
